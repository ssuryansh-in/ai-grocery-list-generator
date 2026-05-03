import { useState, useRef, useEffect, useMemo } from "react";
import { LocalDietClassifier } from "./LocalDietClassifier";
import { PRICE_DB } from "./PriceDB";
import "./index.css";

const CATEGORY_ICONS = {
  produce:"🥦",fruits:"🍎",dairy:"🧀",meat:"🥩",seafood:"🐟",
  bakery:"🍞",grains:"🌾",pantry:"🫙",spices:"🌿",beverages:"🧃",
  frozen:"🧊",snacks:"🥜",condiments:"🫒",other:"🛒",
};
function catIcon(cat) {
  const k = cat.toLowerCase();
  for (const key of Object.keys(CATEGORY_ICONS)) if (k.includes(key)) return CATEGORY_ICONS[key];
  return "🛒";
}

const MEAL_TYPES = ["Breakfast","Lunch","Dinner","Snack","Dessert"];
const DIET_OPTS = ["None","Vegetarian","Vegan","Gluten-Free","Keto","Low-Carb","Paleo"];
const SERVING_OPTS = ["1","2","3","4","5","6","8","10"];

const SUGGESTIONS = [
  "Give me a 5-day keto meal plan grocery list",
  "Ingredients for chicken curry for 4 people",
  "Budget grocery list for a family of 4 for a week",
  "What can I cook with chicken, rice, and broccoli?",
  "Healthy vegan breakfast meal prep shopping list"
];

const API_KEY = process.env.REACT_APP_GROQ_API_KEY || "";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const SYSTEM = `You are a world-class AI Nutritionist and Executive Chef. Your sole purpose is to act as a DOMAIN EXPERT in meal planning, grocery shopping, and culinary arts.
CRITICAL RULES:
1. You are interacting with a user based in INDIA. ALWAYS prioritize Indian cuisine, locally available ingredients (e.g., paneer, dal, specific spices), and culturally appropriate recipes unless the user specifies otherwise.
2. If the user asks about ANYTHING unrelated to food, cooking, or nutrition (e.g., coding, math, politics), you MUST politely refuse and guide the conversation back to food.
3. Always maintain a professional, enthusiastic, and encouraging tone.
4. Keep responses concise, highly actionable, and easy to read.
5. Use appropriate emojis to make the text visually appealing.`;

const localMLModel = new LocalDietClassifier();

async function callGroq(messages, jsonMode) {
  const systemMsg = { role: "system", content: SYSTEM + (jsonMode ? " Respond ONLY with valid JSON." : "") };
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + API_KEY },
    body: JSON.stringify({
      model: "llama-3.1-8b-instant",
      messages: [systemMsg].concat(messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content }))),
      max_tokens: 1000,
      temperature: 0.7
    })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ? data.error.message : "Groq API error");
  return data.choices[0].message.content || "";
}

function getMockPrice(name) {
  const n = name.toLowerCase();
  
  for (const key in PRICE_DB) {
    if (n.includes(key)) {
      return PRICE_DB[key].toString();
    }
  }
  
  let hash = 0;
  for (let i = 0; i < n.length; i++) hash = n.charCodeAt(i) + ((hash << 5) - hash);
  const seed = (Math.abs(hash) % 1000) / 1000; 
  
  if (/saffron|truffle|salmon|steak|vanilla extract|pine nut|lamb|olive oil|protein powder/i.test(n)) {
    return Math.floor(seed * 500 + 400).toString();
  }
  
  if (/paneer|chicken|cheese|almond|cashew|walnut|honey|avocado|berries|ghee|coffee|mutton/i.test(n)) {
    return Math.floor(seed * 250 + 150).toString();
  }
  
  if (/milk|butter|yogurt|curd|dal|lentil|beans|bread|pasta|sugar|egg|apple|banana|mango|spinach|broccoli|tofu/i.test(n)) {
    return Math.floor(seed * 100 + 50).toString();
  }
  
  if (/onion|potato|tomato|salt|pepper|flour|rice|wheat|roti|garlic|ginger|lemon|cumin|spice|water/i.test(n)) {
    return Math.floor(seed * 40 + 10).toString();
  }

  return Math.floor(seed * 160 + 40).toString();
}

function GroceryResult({ result, onCopy, copied, checkedItems, toggleCheck, onGetSubstitute, substitutes, loadingSub }) {
  const totalItems = result.categories.reduce((s, c) => s + c.items.length, 0);
  const checkedCount = Object.keys(checkedItems).filter(k => checkedItems[k]).length;
  const progress = totalItems === 0 ? 0 : Math.round((checkedCount / totalItems) * 100);
  
  const estimatedTotal = useMemo(() => {
    let t = 0;
    result.categories.forEach(c => c.items.forEach(i => t += parseInt(getMockPrice(i.name), 10)));
    return t.toLocaleString('en-IN');
  }, [result]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: "24px" }}>
      {/* Top Bar inside Right Panel */}
      <div className="bento-card no-print" style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: "20px 24px" }}>
        <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "6px", fontWeight: "600" }}>List Progress</div>
            <div style={{ width: "140px", height: "6px", background: "rgba(255,255,255,0.1)", borderRadius: "3px", overflow: "hidden" }}>
              <div style={{ width: `${progress}%`, height: "100%", background: "var(--accent)", transition: "width 0.4s ease" }} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: "11px", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "2px", fontWeight: "600" }}>Est. Total</div>
            <div style={{ fontSize: "18px", fontWeight: "700", color: "var(--text)" }}>₹{estimatedTotal}</div>
          </div>
        </div>
        
        <div style={{ display: "flex", gap: "12px" }}>
          <button onClick={onCopy} className="btn btn-icon" title="Copy List">
            {copied ? "✓" : "📋"}
          </button>
          <button onClick={() => window.print()} className="btn btn-icon" title="Print PDF">
            🖨️
          </button>
        </div>
      </div>

      <div className="bento-scroll" style={{ paddingRight: "10px" }}>
        {result.reasoning && (
          <div className="bento-card no-print" style={{ marginBottom:"24px", border: "1px solid var(--accent-glow)", background: "rgba(16, 185, 129, 0.05)" }}>
            <div className="section-title"><span style={{ fontSize:"16px" }}>🧠</span> AI Context-Aware Reasoning</div>
            <p style={{ margin:0, fontSize:"14px", lineHeight:"1.6", color:"var(--text)" }}>{result.reasoning}</p>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "20px" }}>
          {result.categories.map((cat, catIdx) => (
            <div key={cat.name} className="bento-card" style={{ padding: "20px", animation: `slideUp 0.3s ease ${catIdx * 0.1}s both` }}>
              <div className="section-title" style={{ color: "var(--text)", borderBottom: "1px solid var(--border)", paddingBottom: "12px" }}>
                <span style={{ fontSize: "20px" }}>{catIcon(cat.name)}</span> {cat.name}
              </div>
              <div style={{ display:"flex", flexDirection: "column", gap:"10px", marginTop: "16px" }}>
                {cat.items.map((item, i) => {
                  const itemKey = `${cat.name}-${item.name}`;
                  const isChecked = !!checkedItems[itemKey];
                  const mockPrice = getMockPrice(item.name);
                  
                  return (
                    <div key={i} className="item-row" onClick={() => toggleCheck(itemKey)} style={{ opacity: isChecked ? 0.5 : 1 }}>
                      <div className={`checkbox ${isChecked ? 'checked' : ''}`} />
                      <span style={{ fontSize:"22px" }}>{item.emoji}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize:"15px", fontWeight:"600", textDecoration: isChecked ? "line-through" : "none" }}>{item.name}</div>
                        <div style={{ fontSize:"12px", color:"var(--text-muted)", display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
                          <span>Qty: {item.quantity}</span>
                          <span style={{ color: "var(--accent)", fontWeight: "600" }}>₹{mockPrice}</span>
                        </div>
                        {substitutes[item.name] && (
                          <div style={{ marginTop: "10px", fontSize: "12px", color: "var(--text)", background: "rgba(16, 185, 129, 0.1)", padding: "8px 12px", borderRadius: "8px", borderLeft: "2px solid var(--accent)" }}>
                            <strong>AI Sub:</strong> {substitutes[item.name]}
                          </div>
                        )}
                      </div>
                      <button 
                        onClick={(e) => { e.stopPropagation(); onGetSubstitute(item.name, cat.name); }} 
                        disabled={loadingSub === item.name} 
                        className="btn btn-icon"
                        style={{ padding: "6px", fontSize: "12px" }}
                        title="Get AI Substitute"
                      >
                        {loadingSub === item.name ? "..." : "🔄"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CustomDropdown({ options, value, onChange, width }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="custom-dropdown" style={{ width: width || "100%" }} ref={ref}>
      <div className={`dropdown-header ${open ? "open" : ""}`} onClick={() => setOpen(!open)}>
        <span>{value}</span>
        <span style={{ fontSize: "10px", opacity: 0.5, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>▼</span>
      </div>
      {open && (
        <div className="dropdown-list">
          {options.map(opt => (
            <div key={opt} className={`dropdown-item ${opt === value ? 'selected' : ''}`} onClick={() => { onChange(opt); setOpen(false); }}>
              {opt}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("planner");
  const [meals, setMeals] = useState([]);
  const [mealInput, setMealInput] = useState("");
  const [mealType, setMealType] = useState("Dinner");
  const [servings, setServings] = useState("4");
  const [diet, setDiet] = useState("None");
  const [mlSuggestions, setMlSuggestions] = useState([]);
  const [budget, setBudget] = useState("medium");
  const [restrictions, setRestr] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [checkedItems, setCheckedItems] = useState({});
  const [substitutes, setSubstitutes] = useState({});
  const [loadingSub, setLoadingSub] = useState(null);
  const [copied, setCopied] = useState(false);
  
  const [history, setHistory] = useState([{
    role:"assistant",
    content:"Hello! I'm your AI Grocery & Meal Planning Assistant. I can help you design custom meal plans, generate highly accurate grocery lists, and provide nutritional advice. How can I help you today?",
    grocery: null,
  }]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const bottomRef = useRef(null);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem("aiGrocerySession");
    if (saved) {
      try {
        const p = JSON.parse(saved);
        if (p.history) setHistory(p.history);
        if (p.meals) setMeals(p.meals);
        if (p.result) setResult(p.result);
        if (p.checkedItems) setCheckedItems(p.checkedItems);
        if (p.substitutes) setSubstitutes(p.substitutes);
        if (p.diet) setDiet(p.diet);
        if (p.budget) setBudget(p.budget);
        if (p.restrictions) setRestr(p.restrictions);
      } catch (e) {}
    }
    setIsInitialized(true);
  }, []);

  useEffect(() => {
    if (isInitialized) {
      sessionStorage.setItem("aiGrocerySession", JSON.stringify({ history, meals, result, checkedItems, substitutes, diet, budget, restrictions }));
    }
  }, [history, meals, result, checkedItems, substitutes, diet, budget, restrictions, isInitialized]);

  useEffect(() => { if (bottomRef.current) bottomRef.current.scrollIntoView({ behavior:"smooth" }); }, [history, chatBusy]);

  function toggleCheck(itemKey) { setCheckedItems(p => ({ ...p, [itemKey]: !p[itemKey] })); }
  function addMeal() {
    if (!mealInput.trim()) return;
    setMeals(p => [...p, { id:Date.now(), name:mealInput.trim(), type:mealType, servings }]);
    setMealInput("");
  }

  async function getSubstitute(itemName, catName) {
    setLoadingSub(itemName);
    try {
      const prompt = `As a Domain Expert, provide an alternative for "${itemName}" (Category: ${catName}). Diet: ${diet}, Budget: ${budget}. JSON format: {"substitute": "Name and brief reason."}`;
      const raw = await callGroq([{role:"user", content: prompt}], true);
      const parsed = JSON.parse(raw.replace(/```json|```/gi,"").trim());
      setSubstitutes(p => ({...p, [itemName]: parsed.substitute}));
    } catch(e) {
      setSubstitutes(p => ({...p, [itemName]: "Failed to fetch AI substitute."}));
    }
    setLoadingSub(null);
  }

  function handleCopyList(targetResult) {
    if (!targetResult || !targetResult.categories) return;
    const text = targetResult.categories.map(c => 
      `${c.name.toUpperCase()}\n` + c.items.map(i => `[ ] ${i.emoji} ${i.name} (Qty: ${i.quantity})`).join("\n")
    ).join("\n\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function plannerPrompt() {
    return `Meal Plan:
${meals.map(m => `- ${m.type}: ${m.name} (${m.servings} srv)`).join("\n")}
Diet: ${diet}. Restrictions: ${restrictions}. Budget: ${budget}.
Act as a Domain Expert. Think step-by-step. Respond ONLY in valid JSON matching exactly this schema:
{"reasoning":"2-3 sentences of logic","categories":[{"name":"Produce","items":[{"emoji":"🥦","name":"Broccoli","quantity":"2 heads"}]}],"tips":"..."}`;
  }

  async function generate() {
    if (!meals.length) return alert("Add a meal first!");
    setLoading(true);
    try {
      const raw = await callGroq([{ role:"user", content: plannerPrompt() }], true);
      setResult(JSON.parse(raw.replace(/```json|```/gi,"").trim()));
      setCheckedItems({}); setSubstitutes({});
    } catch(e) {
      alert("AI Error: " + e.message);
    }
    setLoading(false);
  }

  async function sendChat(overrideText) {
    const text = (typeof overrideText === "string" ? overrideText : chatInput).trim();
    if (!text || chatBusy) return;
    setChatInput("");
    const next = [...history, { role:"user", content:text, grocery:null }];
    setHistory(next);
    setChatBusy(true);
    try {
      const msgs = next.map(m => ({ role:m.role, content:m.content }));
      if (/grocery|list|recipe|cook/i.test(text)) {
        const p = text + `\nRespond with JSON schema: {"message":"...","reasoning":"...","categories":[{"name":"...","items":[{"emoji":"...","name":"...","quantity":"..."}]}]}`;
        const raw = await callGroq([...msgs.slice(0,-1), { role:"user", content:p }], true);
        const data = JSON.parse(raw.replace(/```json|```/gi,"").trim());
        setHistory(h => [...h, { role:"assistant", content:data.message, grocery:data.categories ? data : null }]);
      } else {
        const reply = await callGroq(msgs, false);
        setHistory(h => [...h, { role:"assistant", content:reply, grocery:null }]);
      }
    } catch(e) {
      setHistory(h => [...h, { role:"assistant", content:"Error: " + e.message, grocery:null }]);
    }
    setChatBusy(false);
  }

  return (
    <div className="dashboard-layout">
      {/* LEFT PANEL: Controls & Settings */}
      <div className="bento-card no-print" style={{ padding: "0" }}>
        
        {/* Header Area */}
        <div style={{ padding: "28px 24px 20px", borderBottom: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "8px" }}>
            <span style={{ fontSize: "32px" }}>🥑</span>
            <h1 style={{ fontSize: "20px" }}>AI Grocery Planner</h1>
          </div>
          <p style={{ fontSize: "13px", color: "var(--text-muted)", margin: 0 }}>Powered by Llama-3 8B</p>
          
          <div style={{ display: "flex", gap: "8px", marginTop: "24px" }}>
            <button className={`chip ${tab === "planner" ? "active" : ""}`} onClick={() => setTab("planner")} style={{ flex: 1, textAlign: "center" }}>Planner</button>
            <button className={`chip ${tab === "chat" ? "active" : ""}`} onClick={() => setTab("chat")} style={{ flex: 1, textAlign: "center" }}>AI Chat</button>
          </div>
        </div>

        {/* Scrollable Left Content */}
        <div className="bento-scroll" style={{ padding: "24px" }}>
          {tab === "planner" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "32px" }}>
              
              {/* Add Meals Section */}
              <div>
                <div className="section-title">🍽️ Add Meals</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  <input className="modern-input" value={mealInput} onChange={e => setMealInput(e.target.value)} onKeyDown={e => e.key==="Enter" && addMeal()} placeholder="e.g. Chicken Alfredo" />
                  <div style={{ display: "flex", gap: "12px" }}>
                    <div style={{ flex: 1 }}>
                      <CustomDropdown options={MEAL_TYPES} value={mealType} onChange={setMealType} />
                    </div>
                    <CustomDropdown options={SERVING_OPTS} value={servings} onChange={setServings} width="90px" />
                  </div>
                  <button className="btn btn-primary" onClick={addMeal} style={{ width: "100%", marginTop: "4px" }}>+ Add to Menu</button>
                </div>
              </div>

              {/* Current Menu */}
              {meals.length > 0 && (
                <div>
                  <div className="section-title" style={{ justifyContent: "space-between" }}>
                    <span>Menu ({meals.length})</span>
                    <span onClick={() => setMeals([])} style={{ fontSize: "10px", color: "var(--danger)", cursor: "pointer" }}>CLEAR</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {meals.map(m => (
                      <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(0,0,0,0.2)", padding: "10px 14px", borderRadius: "12px", border: "1px solid var(--border)" }}>
                        <div>
                          <div style={{ fontSize: "14px", fontWeight: "600" }}>{m.name}</div>
                          <div style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>{m.type} • {m.servings} servings</div>
                        </div>
                        <button onClick={() => setMeals(p => p.filter(x => x.id !== m.id))} className="btn-icon" style={{ padding: "4px 8px", border: "none", color: "var(--text-muted)" }}>×</button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Preferences */}
              <div>
                <div className="section-title">⚙️ AI Settings</div>
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span>Diet</span>
                      <button 
                        onClick={() => {
                          const allMeals = meals.map(m => m.name).join(" ") + " " + mealInput;
                          const prediction = localMLModel.predict(allMeals);
                          setDiet(prediction.primary);
                          setMlSuggestions(localMLModel.suggestGroceries(prediction.labels));
                        }}
                        className="btn" 
                        style={{ background: "rgba(16,185,129,0.1)", color: "var(--accent)", border: "1px solid var(--border)", fontSize: "10px", padding: "4px 8px" }}>
                        🪄 ML Auto-Detect
                      </button>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                      {DIET_OPTS.map(d => <span key={d} className={`chip ${diet===d?"active":""}`} onClick={()=>setDiet(d)}>{d}</span>)}
                    </div>
                    {mlSuggestions.length > 0 && (
                      <div style={{ marginTop: "12px", padding: "12px", background: "rgba(16, 185, 129, 0.05)", borderRadius: "8px", border: "1px dashed var(--accent)" }}>
                        <div style={{ fontSize: "11px", color: "var(--accent)", marginBottom: "8px", fontWeight: "600", textTransform: "uppercase", letterSpacing: "1px" }}>🤖 ML Content-Based Recommendations</div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                          {mlSuggestions.map(s => <span key={s} className="chip" style={{ background: "var(--bg-secondary)", fontSize: "11px" }}>+ {s}</span>)}
                        </div>
                      </div>
                    )}
                  </div>
                  <div>
                    <div style={{ fontSize: "12px", color: "var(--text-muted)", marginBottom: "8px" }}>Budget Optimizing</div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      {["low","medium","high"].map(b => <span key={b} className={`chip ${budget===b?"active":""}`} onClick={()=>setBudget(b)}>{b}</span>)}
                    </div>
                  </div>
                  <input className="modern-input" value={restrictions} onChange={e => setRestr(e.target.value)} placeholder="Allergies / Instructions" />
                </div>
              </div>
              
            </div>
          ) : (
            <div style={{ color: "var(--text-muted)", fontSize: "14px", lineHeight: "1.6" }}>
              <p>Chat directly with the Llama-3 Domain Expert.</p>
              <p>Ask it to generate recipes, critique your diet, or build a custom shopping list on the fly.</p>
            </div>
          )}
        </div>
        
        {/* Generate Button Area */}
        {tab === "planner" && (
          <div style={{ padding: "20px 24px", borderTop: "1px solid var(--border)", background: "rgba(0,0,0,0.2)" }}>
            <button className="btn btn-accent" onClick={generate} disabled={loading} style={{ width: "100%", height: "54px" }}>
              {loading ? "Analyzing..." : "Generate List"}
            </button>
          </div>
        )}
      </div>

      {/* RIGHT PANEL: Output / Chat */}
      <div className="bento-card" style={{ padding: 0, background: "transparent", border: "none", backdropFilter: "none", boxShadow: "none" }}>
        {tab === "planner" ? (
          result ? (
            <GroceryResult result={result} checkedItems={checkedItems} toggleCheck={toggleCheck} onGetSubstitute={getSubstitute} substitutes={substitutes} loadingSub={loadingSub} onCopy={() => handleCopyList(result)} copied={copied} />
          ) : (
            <div className="bento-card no-print" style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", textAlign: "center", border: "1px dashed var(--border)" }}>
              <div style={{ fontSize: "64px", opacity: 0.2, marginBottom: "16px" }}>🛒</div>
              <h2 style={{ fontSize: "20px", color: "var(--text-muted)" }}>Ready to Generate</h2>
              <p style={{ color: "var(--text-dim)", maxWidth: "300px", marginTop: "8px" }}>Build your meal plan on the left to see the AI's optimized grocery list here.</p>
            </div>
          )
        ) : (
          <div className="bento-card" style={{ height: "100%", padding: 0, display: "flex", flexDirection: "column" }}>
            
            {/* Chat Suggestions Header */}
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", background: "rgba(0,0,0,0.2)" }}>
              <div style={{ display:"flex", gap:"8px", flexWrap:"wrap" }}>
                {SUGGESTIONS.map(s => (
                  <span key={s} onClick={() => sendChat(s)} className="chip" style={{ fontSize: "11px", padding: "8px 12px", background: "rgba(16, 185, 129, 0.05)", borderColor: "var(--border)" }}>
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="bento-scroll" style={{ padding: "24px", display: "flex", flexDirection: "column", gap: "20px" }}>
              {history.map((msg, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: msg.role==="user"?"flex-end":"flex-start" }}>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", textTransform: "uppercase", letterSpacing: "1px" }}>
                    {msg.role==="user"?"You":"🤖 Llama-3 AI"}
                  </div>
                  <div className={`chat-bubble ${msg.role==="user"?"chat-user":"chat-ai"}`}>
                    <div style={{ whiteSpace: "pre-wrap" }}>{msg.content}</div>
                    {msg.grocery && (
                      <div style={{ marginTop: "20px", borderTop: "1px solid var(--border)", paddingTop: "20px" }}>
                        <GroceryResult result={msg.grocery} checkedItems={checkedItems} toggleCheck={toggleCheck} onGetSubstitute={getSubstitute} substitutes={substitutes} loadingSub={loadingSub} onCopy={() => handleCopyList(msg.grocery)} copied={copied} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {chatBusy && (
                <div style={{ alignSelf: "flex-start" }}>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: "6px", textTransform: "uppercase" }}>🤖 Llama-3 AI</div>
                  <div className="chat-bubble chat-ai" style={{ animation: "pulseGlow 1.5s infinite" }}>Thinking...</div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
            
            <div style={{ padding: "20px", borderTop: "1px solid var(--border)", background: "var(--panel-solid)" }}>
              <div style={{ display: "flex", gap: "12px" }}>
                <input className="modern-input" value={chatInput} onChange={e=>setChatInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendChat()} placeholder="Ask the AI Domain Expert..." style={{ background: "var(--bg)" }} />
                <button className="btn btn-accent" onClick={sendChat} disabled={chatBusy || !chatInput.trim()}>Send</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
