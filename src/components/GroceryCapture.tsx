import { Capacitor } from '@capacitor/core';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { BarcodeFormat, BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { Mic, ScanBarcode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { expandUpcE, lookupProduct } from '../barcodeProduct';
import { parseItem, splitVoiceItems } from '../groceryEntry';

type WebSpeech = {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type BrowserCapabilities = Window & {
  SpeechRecognition?: new () => WebSpeech;
  webkitSpeechRecognition?: new () => WebSpeech;
  BarcodeDetector?: new (options: { formats: string[] }) => {
    detect: (video: HTMLVideoElement) => Promise<{ rawValue: string; format: string }[]>;
  };
};

const browser = window as BrowserCapabilities;
const android = Capacitor.getPlatform() === 'android';
const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
const formats = [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE];

async function scanInBrowser(video: HTMLVideoElement, signal: AbortSignal) {
  if (!browser.BarcodeDetector) return '';
  const detector = new browser.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
  const stop = () => stream.getTracks().forEach(track => track.stop());
  signal.addEventListener('abort', stop, { once: true });
  try {
    if (signal.aborted) return '';
    video.srcObject = stream;
    await video.play();
    const deadline = Date.now() + 30000;
    while (!signal.aborted && Date.now() < deadline) {
      if (video.readyState >= 2) {
        const [match] = await detector.detect(video);
        if (match) return match.format === 'upc_e' ? expandUpcE(match.rawValue) ?? '' : match.rawValue;
      }
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    return '';
  } finally {
    stop();
    if (video.srcObject === stream) video.srcObject = null;
    signal.removeEventListener('abort', stop);
  }
}

async function listenInBrowser(signal: AbortSignal) {
  if (!Speech || signal.aborted) return '';
  return new Promise<string>((resolve, reject) => {
    const recognition = new Speech();
    recognition.lang = navigator.language || 'en-US';
    const cancel = () => {
      recognition.abort();
      resolve('');
    };
    signal.addEventListener('abort', cancel, { once: true });
    recognition.onresult = event => resolve(event.results[0]?.[0]?.transcript ?? '');
    recognition.onerror = () => reject(new Error('Could not recognize speech.'));
    recognition.onend = () => resolve('');
    try {
      recognition.start();
    } catch (error) {
      reject(error);
    }
  });
}

export default function GroceryCapture({ disabled, onItems }: {
  disabled: boolean;
  onItems: (items: ReturnType<typeof parseItem>[]) => Promise<boolean | undefined>;
}) {
  const [canScan, setCanScan] = useState(!android && !!browser.BarcodeDetector && !!navigator.mediaDevices?.getUserMedia);
  const [canSpeak, setCanSpeak] = useState(!android && !!Speech);
  const [busy, setBusy] = useState<'barcode' | 'voice'>();
  const [message, setMessage] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const operation = useRef<AbortController>();
  const submit = useRef(onItems);
  submit.current = onItems;

  useEffect(() => {
    let active = true;
    if (android) {
      void BarcodeScanner.isSupported().then(({ supported }) => {
        if (active) setCanScan(supported);
      }).catch(() => {});
      void SpeechRecognition.available().then(({ available }) => {
        if (active) setCanSpeak(available);
      }).catch(() => {});
    }
    return () => {
      active = false;
      operation.current?.abort();
    };
  }, []);

  const capture = async (kind: 'barcode' | 'voice') => {
    if (operation.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    operation.current = controller;
    setBusy(kind);
    setMessage(kind === 'barcode' ? 'Aim the camera at a product barcode.' : 'Listening… Say items such as “milk and eggs.”');
    try {
      if (kind === 'barcode') {
        let code: string;
        if (android) {
          const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
          if (signal.aborted) return;
          if (!available) {
            await BarcodeScanner.installGoogleBarcodeScannerModule();
            if (!signal.aborted) setMessage('Scanner is downloading. Try Scan barcode again in a moment.');
            return;
          }
          const result = await BarcodeScanner.scan({ formats, autoZoom: true });
          const barcode = result.barcodes[0];
          code = barcode?.format === BarcodeFormat.UpcE
            ? expandUpcE(barcode.rawValue ?? '') ?? ''
            : barcode?.rawValue ?? '';
        } else {
          code = video.current ? await scanInBrowser(video.current, signal) : '';
        }
        if (signal.aborted) return;
        if (!code) {
          setMessage('No barcode found. Try again or enter the item manually.');
          return;
        }
        setMessage('Looking up the barcode in Open Food Facts…');
        const name = await lookupProduct(code, signal);
        if (signal.aborted) return;
        if (!name) {
          setMessage('Product not found in Open Food Facts. You can enter it manually.');
          return;
        }
        setMessage('');
        await submit.current([{ name }]);
      } else {
        let transcript: string;
        if (android) {
          let { speechRecognition } = await SpeechRecognition.checkPermissions();
          if (speechRecognition !== 'granted' && !signal.aborted) {
            ({ speechRecognition } = await SpeechRecognition.requestPermissions());
          }
          if (signal.aborted) return;
          if (speechRecognition !== 'granted') {
            setMessage('Microphone access is needed for voice add.');
            return;
          }
          const result = await SpeechRecognition.start({
            language: navigator.language || 'en-US', maxResults: 1, popup: true,
          });
          transcript = result.matches?.[0] ?? '';
        } else {
          transcript = await listenInBrowser(signal);
        }
        if (signal.aborted) return;
        const items = splitVoiceItems(transcript).map(parseItem);
        if (!items.length) {
          setMessage('No items heard. Try again or type an item.');
          return;
        }
        setMessage('');
        await submit.current(items);
      }
    } catch (error) {
      if (!signal.aborted) {
        const detail = error instanceof Error ? error.message : '';
        if (detail === 'scan canceled.' || (android && kind === 'voice' && detail === '0')) setMessage('');
        else setMessage(kind === 'barcode' ? 'Could not scan or look up this barcode. Try again, or enter the item manually.' : 'Could not use voice add. Check your microphone access and try again.');
      }
    } finally {
      if (operation.current === controller) {
        operation.current = undefined;
        setBusy(undefined);
      }
    }
  };

  if (!canScan && !canSpeak) return null;
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        {canScan && <button type="button" disabled={disabled || !!busy} onClick={() => capture('barcode')} className="flex items-center gap-1 rounded border px-3 py-2 text-sm disabled:opacity-50"><ScanBarcode size={17} /> Scan barcode</button>}
        {canSpeak && <button type="button" disabled={disabled || !!busy} onClick={() => capture('voice')} className="flex items-center gap-1 rounded border px-3 py-2 text-sm disabled:opacity-50"><Mic size={17} /> Voice add</button>}
        {!android && busy && !disabled && <button type="button" className="rounded border px-3 py-2 text-sm" onClick={() => {
          operation.current?.abort();
          operation.current = undefined;
          setBusy(undefined);
          setMessage('');
        }}>Cancel</button>}
      </div>
      {message && <p role="status" className="mt-2 text-sm text-gray-700">{message}</p>}
      {!android && canScan && <video ref={video} hidden={busy !== 'barcode'} muted playsInline className="mt-2 w-full rounded" />}
    </div>
  );
}
