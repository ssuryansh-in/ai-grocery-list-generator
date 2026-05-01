// custom diet classifier using tf-idf
const STOP_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "with", "for", "to", "in",
  "of", "on", "some", "is", "it", "this", "that", "was", "are", "be", "been", "from"
]);

const NORMALIZATION = {
  chapati: "roti", phulka: "roti", curd: "yogurt", dahi: "yogurt",
  soyabean: "soy", soybeans: "soy", tofuya: "tofu", atta: "wheat",
  makhan: "butter", paneer: "cottagecheese", mozzarella: "cheese",
  cheddar: "cheese", parmesan: "cheese", quinoaa: "quinoa",
  oatmilk: "oatmilk", mutton: "lamb", palak: "spinach", brinjal: "eggplant",
  dhal: "lentils", chana: "chickpeas", jeera: "cumin", haldi: "turmeric"
};

const BOOSTS = {
  tofu: { Vegan: 5 }, soy: { Vegan: 4 }, lentils: { Vegan: 3 }, chickpeas: { Vegan: 4 }, quinoa: { Vegan: 3 },
  cottagecheese: { Vegetarian: 5 }, cheese: { Vegetarian: 4 }, yogurt: { Vegetarian: 3 }, butter: { Vegetarian: 2 },
  bacon: { Keto: 6 }, avocado: { Keto: 4 }, eggs: { Keto: 3 }, steak: { Keto: 5 }, salmon: { Keto: 4 },
  cauliflower: { "Low-Carb": 5 }, zucchini: { "Low-Carb": 4 },
  almonds: { Paleo: 3 }, walnuts: { Paleo: 3 }, berries: { Paleo: 3 },
  jowar: { "Gluten-Free": 5 }, bajra: { "Gluten-Free": 5 }, ragi: { "Gluten-Free": 5 }, besan: { "Gluten-Free": 4 }
};

const PENALTIES = {
  bread: { Keto: -6 }, sugar: { Keto: -7 }, cake: { Keto: -8 }, rice: { Keto: -5 }, potato: { Keto: -5 },
  wheat: { "Gluten-Free": -8 }, naan: { "Gluten-Free": -7 }, pasta: { "Gluten-Free": -7 },
  chicken: { Vegan: -10, Vegetarian: -10 }, beef: { Vegan: -10, Vegetarian: -10 }, pork: { Vegan: -10, Vegetarian: -10 },
  fish: { Vegan: -10, Vegetarian: -10 }, lamb: { Vegan: -10, Vegetarian: -10 },
  butter: { Vegan: -7 }, cheese: { Vegan: -8 }, yogurt: { Vegan: -7 }, eggs: { Vegan: -6 }
};

function tokenize(text) {
  return text.toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .map(word => NORMALIZATION[word] || word)
    .filter(word => word.length > 2 && !STOP_WORDS.has(word));
}

export class LocalDietClassifier {
  constructor() {
    this.dataset = [
      { text: "broccoli salad tofu lentils chickpeas soy milk quinoa kale spinach avocado", label: "Vegan" },
      { text: "vegan cheese almond milk cashew cream seitan oat milk flax seeds", label: "Vegan" },
      { text: "mushroom risotto nutritional yeast roasted asparagus", label: "Vegan" },
      { text: "rajma chawal kidney beans rice tomato gravy", label: "Vegan" },
      { text: "chana masala chickpea curry vegan roti", label: "Vegan" },
      { text: "cheese milk butter cottagecheese yogurt cream eggs whey", label: "Vegetarian" },
      { text: "palak paneer garlic naan mango lassi", label: "Vegetarian" },
      { text: "macaroni cheese pizza pasta marinara sauce", label: "Vegetarian" },
      { text: "shahi paneer malai kofta dal makhani", label: "Vegetarian" },
      { text: "almond flour avocado bacon eggs steak butter cheese heavy cream", label: "Keto" },
      { text: "keto fat bombs macadamia nuts coconut oil salmon", label: "Keto" },
      { text: "grilled ribeye steak creamed spinach bacon", label: "Keto" },
      { text: "paneer tikka keto high fat low carb", label: "Keto" },
      { text: "chicken breast steamed broccoli cauliflower rice zucchini noodles", label: "Low-Carb" },
      { text: "turkey meatballs sugar free tomato sauce parmesan", label: "Low-Carb" },
      { text: "grilled fish tikka cucumber salad low carb", label: "Low-Carb" },
      { text: "sweet potato grass fed beef salmon berries almonds walnuts", label: "Paleo" },
      { text: "bone broth venison free range eggs vegetables", label: "Paleo" },
      { text: "paleo chicken curry coconut milk sweet potato", label: "Paleo" },
      { text: "rice quinoa corn tortillas gluten free oats tamari tapioca", label: "Gluten-Free" },
      { text: "jowar roti bajra bhakri gluten free flatbread", label: "Gluten-Free" },
      { text: "ragi dosa finger millet gluten free breakfast", label: "Gluten-Free" },
      { text: "besan chilla chickpea flour no gluten", label: "Gluten-Free" },
      { text: "fried chicken sandwich french fries soda", label: "None" },
      { text: "butter chicken garlic naan basmati rice", label: "None" },
      { text: "mutton biryani raita dessert", label: "None" },
      { text: "fish curry steamed white rice", label: "None" },
      { text: "beef stew potatoes carrots", label: "None" }
    ];

    this.vocabulary = new Set();
    this.classWordCounts = {};
    this.classCounts = {};
    this.documentFrequencies = {};
    this.totalDocs = this.dataset.length;
    this.train();
  }

  train() {
    this.dataset.forEach(doc => {
      const label = doc.label;
      if (!this.classCounts[label]) {
        this.classCounts[label] = 0;
        this.classWordCounts[label] = {};
      }
      this.classCounts[label]++;

      const words = tokenize(doc.text);
      const uniqueWords = new Set(words);

      uniqueWords.forEach(word => {
        this.documentFrequencies[word] = (this.documentFrequencies[word] || 0) + 1;
      });

      words.forEach(word => {
        this.vocabulary.add(word);
        this.classWordCounts[label][word] = (this.classWordCounts[label][word] || 0) + 1;
      });
    });
  }

  predict(text) {
    if (!text || text.trim() === "") {
      return { primary: "None", labels: [], confidence: 0, scores: {} };
    }

    const words = tokenize(text);
    const rawScores = {};
    let maxScore = -Infinity;

    for (const label in this.classCounts) {
      let score = Math.log(this.classCounts[label] / this.totalDocs);
      const totalWordsInClass = Object.values(this.classWordCounts[label]).reduce((a, b) => a + b, 0);

      words.forEach(word => {
        const count = this.classWordCounts[label][word] || 0;
        const termProb = (count + 1) / (totalWordsInClass + this.vocabulary.size);
        const docFreq = this.documentFrequencies[word] || 1;
        const idf = Math.log((this.totalDocs + 1) / (docFreq + 1));

        score += idf * Math.log(termProb);

        if (BOOSTS[word] && BOOSTS[word][label]) score += BOOSTS[word][label];
        if (PENALTIES[word] && PENALTIES[word][label]) score += PENALTIES[word][label];
      });

      rawScores[label] = score;
      if (score > maxScore) maxScore = score;
    }

    const expScores = {};
    let totalExp = 0;

    for (const label in rawScores) {
      expScores[label] = Math.exp(rawScores[label] - maxScore);
      totalExp += expScores[label];
    }

    const probabilities = {};
    for (const label in expScores) {
      probabilities[label] = +(expScores[label] / totalExp).toFixed(3);
    }

    const sorted = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);
    const labels = sorted.filter(([_, score]) => score >= 0.15).map(([label]) => label);

    return {
      primary: sorted[0][0],
      confidence: sorted[0][1],
      labels,
      scores: probabilities,
      tokens: words
    };
  }

  suggestGroceries(labels = []) {
    const groceryMap = {
      Vegan: ["Tofu", "Lentils", "Chickpeas", "Quinoa", "Oat Milk", "Spinach"],
      Vegetarian: ["Paneer", "Greek Yogurt", "Cheese", "Milk", "Butter"],
      Keto: ["Eggs", "Avocados", "Cheese", "Salmon", "Almond Flour"],
      "Low-Carb": ["Cauliflower", "Zucchini", "Broccoli", "Cucumber"],
      Paleo: ["Sweet Potato", "Walnuts", "Berries", "Grass-fed Beef"],
      "Gluten-Free": ["Jowar", "Bajra", "Ragi", "Rice Flour"],
      None: ["Rice", "Onion", "Tomato", "Chicken", "Eggs", "Garlic"]
    };

    const suggestions = new Set();
    labels.forEach(label => {
      if (groceryMap[label]) {
        groceryMap[label].forEach(item => suggestions.add(item));
      }
    });

    return Array.from(suggestions);
  }
}
