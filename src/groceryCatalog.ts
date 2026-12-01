const categories = {
  Produce: 'Apples|Apricots|Asparagus|Avocados|Bananas|Basil|Beets|Bell peppers|Blackberries|Blueberries|Bok choy|Broccoli|Brussels sprouts|Cabbage|Cantaloupe|Carrots|Cauliflower|Celery|Cherries|Cilantro|Clementines|Collard greens|Corn|Cucumbers|Dill|Eggplant|Garlic|Ginger|Grapefruit|Grapes|Green beans|Green onions|Jalapeños|Kale|Kiwi|Lemons|Lettuce|Limes|Mangoes|Mint|Mushrooms|Nectarines|Okra|Onions|Oranges|Parsley|Peaches|Pears|Peas|Pineapple|Plums|Potatoes|Pumpkin|Radishes|Raspberries|Romaine|Rosemary|Shallots|Spinach|Squash|Strawberries|Sweet potatoes|Thyme|Tomatoes|Watermelon|Zucchini',
  'Dairy & eggs': 'Milk|Eggs|Butter|Cheddar|Cottage cheese|Cream cheese|Feta|Goat cheese|Greek yogurt|Half-and-half|Heavy cream|Mozzarella|Oat milk|Parmesan|Ricotta|Sour cream|Swiss cheese|Yogurt',
  'Meat & seafood': 'Bacon|Chicken breast|Chicken thighs|Cod|Deli ham|Deli turkey|Ground beef|Ground turkey|Hot dogs|Pork chops|Salmon|Sausage|Shrimp|Steak|Tilapia|Tuna',
  Bakery: 'Bagels|Baguette|Bread|Brioche|Croissants|Dinner rolls|English muffins|Hamburger buns|Hot dog buns|Pita|Sourdough|Tortillas|Whole wheat bread',
  Pantry: 'Almonds|Apple cider vinegar|Baking powder|Baking soda|Barbecue sauce|Basmati rice|Black beans|Black pepper|Brown rice|Brown sugar|Canned corn|Canned tomatoes|Canned tuna|Cashews|Cereal|Chicken broth|Chickpeas|Chocolate chips|Cinnamon|Coconut milk|Cooking spray|Cornstarch|Crackers|Cumin|Dried fruit|Flour|Granola|Honey|Hot sauce|Ketchup|Kidney beans|Lentils|Macaroni|Maple syrup|Mayonnaise|Mustard|Oats|Olive oil|Olives|Pancake mix|Paprika|Pasta|Pasta sauce|Peanut butter|Pecans|Pickles|Pinto beans|Popcorn|Quinoa|Raisins|Rice|Salsa|Salt|Sesame oil|Soy sauce|Spaghetti|Sugar|Taco seasoning|Tomato paste|Trail mix|Vanilla extract|Vegetable broth|Vegetable oil|Walnuts|White vinegar',
  Frozen: 'Frozen berries|Frozen broccoli|Frozen corn|Frozen fries|Frozen meals|Frozen peas|Frozen pizza|Frozen spinach|Frozen waffles|Ice cream',
  'Prepared foods': 'Mac & cheese|Fish and chips|Soup',
  Drinks: 'Apple juice|Coffee|Coffee creamer|Cranberry juice|Green tea|Lemonade|Orange juice|Sparkling water|Tea|Water',
  'Household & pets': 'Aluminum foil|Cat food|Dish soap|Dishwasher tablets|Dog food|Freezer bags|Laundry detergent|Paper towels|Parchment paper|Plastic wrap|Sponges|Toilet paper|Trash bags',
};

export const catalog = Object.entries(categories).flatMap(([category, names]) =>
  names.split('|').map(name => ({ name, category }))
);

export const staples = [
  { name: 'Weekly basics', items: ['Milk', 'Eggs', 'Bread', 'Bananas', 'Apples', 'Lettuce', 'Chicken breast'] },
  { name: 'Breakfast', items: ['Eggs', 'Greek yogurt', 'Oats', 'Blueberries', 'Coffee', 'Orange juice'] },
  { name: 'Taco night', items: ['Tortillas', 'Ground beef', 'Taco seasoning', 'Lettuce', 'Tomatoes', 'Cheddar', 'Salsa'] },
];
