const cats = [
  "Biryani",
  "Pizza",
  "Burgers",
  "South Indian",
  "North Indian",
  "Chinese",
  "Desserts",
  "Beverages",
  "Healthy Food",
  "Snacks",
];
const dishes = [
  "Chicken Dum Biryani|Mutton Biryani|Veg Biryani|Paneer Biryani|Egg Biryani|Chicken 65 Rice|Gongura Biryani",
  "Margherita|Veg Supreme|Chicken Tikka Pizza|Paneer Pizza|Corn and Cheese|Pepperoni|Pesto Mushroom",
  "Chicken Cheeseburger|Chicken Zinger|Aloo Tikki Burger|Double Chicken|Paneer Burger|Veg Slider|Mushroom Melt",
  "Masala Dosa|Idli|Medu Vada|Rava Dosa|Uttapam|Ghee Dosa|Podi Idli",
  "Butter Chicken|Paneer Butter Masala|Dal Makhani|Kadai Paneer|Chicken Tikka|Chole Kulche|Malai Kofta",
  "Hakka Noodles|Chicken Fried Rice|Chilli Paneer|Veg Manchurian|Schezwan Rice|Chicken Noodles|Gobi 65",
  "Brownie|Vanilla Sundae|Chocolate Fudge|Caramel Waffle|Mango Ice Cream|Chocolate Truffle|Nutella Pancakes",
  "Lime Soda|Mango Cooler|Peach Iced Tea|Mint Mojito|Orange Fizz|Fruit Punch|Pineapple Juice",
  "Quinoa Bowl|Avocado Salad|Chickpea Salad|Chicken Bowl|Tofu Stir Fry|Paneer Salad|Corn Salad",
  "Punjabi Samosa|Pani Puri|Pav Bhaji|Dahi Puri|Bhel Puri|Aloo Chaat|Vada Pav",
];
const photo = (n) => "/photos/" + n + ".webp";
const categories = cats.map((name, i) => ({
  name,
  image: photo([8, 1, 2, 12, 10, 6, 4, 5, 3, 13][i]),
}));
const shops =
  "Dum House|Slice Social|The Burger Club|Chutney Co.|Spice Courtyard|Wok Street|Sugar & Silk|Juice Lab|Green Theory|Chaat Bazaar|Nawab’s Kitchen|Charcoal & Cream|Little Napoli|Idli Station|Garden Bowls"
    .split("|")
    .map((name, i) => {
      const c = i < 10 ? i : [0, 4, 1, 3, 8][i - 10],
        image = photo(
          [8, 1, 19, 12, 14, 17, 4, 5, 21, 28, 9, 16, 18, 27, 3][i],
        );
      return {
        name,
        cuisine:
          cats[c] +
          ", " +
          [
            "Hyderabadi",
            "Italian",
            "American",
            "Breakfast",
            "Punjabi",
            "Asian",
            "Bakery",
            "Juices",
            "Salads",
            "Street Food",
          ][c],
        image,
        line: "Banjara Hills, Hyderabad",
        lat: 17.4126 + 0.006 * ((i % 6) + 1),
        lng: 78.4347 + 0.005 * ((i % 7) - 3),
        eta: 20 + (i % 5) * 5,
        cost: 20000 + (i % 5) * 5000,
        rating: [4.8, 4.7, 4.6, 4.9, 4.5][i % 5],
        approved: true,
        offer: i % 3 === 2 ? "20% OFF up to ₹80" : "40% OFF up to ₹120",
        c,
        menu: dishes[c]
          .split("|")
          .map((name, j) => ({
            name,
            image,
            price:
              ([249, 199, 149, 89, 229, 159, 119, 89, 169, 69][c] + j * 10) *
              100,
            veg: !/chicken|mutton|egg|pepperoni/i.test(name),
            description: [
              "Saffron rice and mint",
              "Hand-stretched with house sauce",
              "Toasted bun and house sauce",
              "With chutney and sambar",
              "Freshly ground masala",
              "Wok tossed with ginger",
              "From our dessert kitchen",
              "Served chilled",
              "House dressing",
              "Tangy chutney",
            ][c],
          })),
      };
    });
module.exports = { categories, shops };
