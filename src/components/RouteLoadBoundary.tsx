import { Component, PropsWithChildren } from "react";
import { useLocation } from "react-router-dom";

class ScreenLoadBoundary extends Component<PropsWithChildren> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <section className="mx-auto max-w-md rounded border border-green-200 bg-green-50 p-4 text-green-950">
        <p className="mb-2 font-semibold">Out of Broccoli</p>
        <p role="alert">Couldn’t open this screen. Check your connection and try again.</p>
        <button
          type="button"
          className="mt-4 rounded bg-green-800 px-4 py-2 font-semibold text-white"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    );
  }
}

export default function RouteLoadBoundary({ children }: PropsWithChildren) {
  const { pathname } = useLocation();
  return <ScreenLoadBoundary key={pathname}>{children}</ScreenLoadBoundary>;
}
