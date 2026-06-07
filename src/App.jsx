import { useState, useEffect, useCallback } from "react";

/* ─────────────────────────────────────────
   FONT LOADER
───────────────────────────────────────── */
function useFonts() {
  useEffect(() => {
    const link = document.createElement("link");
    link.href = "https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap";
    link.rel = "stylesheet";
    document.head.appendChild(link);
    const style = document.createElement("style");
    style.textContent = `* { font-family: 'Outfit', sans-serif !important; box-sizing: border-box; } ::-webkit-scrollbar { display: none; }`;
    document.head.appendChild(style);
    return () => { 
      document.head.removeChild(link); 
      document.head.removeChild(style); 
    };
  }, []);
}

/* ─────────────────────────────────────────
   CONSTANTS & UTILITIES
───────────────────────────────────────── */
const LAT_DEFAULT = 25.7439;
const LNG_DEFAULT = 89.2752;
const P_METHOD_DEFAULT = 1;
const JOURNEY_TOTAL = 66;
const DAYS_S = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const DAYS_F = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const getDayType = (date) => {
  const d = new Date(date).getDay();
  if (d === 5) return "free";
  if (d === 6 || d === 0 || d === 1) return "long";
  return "early";
};

const TYPE_LABEL = {
  free:  "Free Day · Deep Work",
  long:  "Office  11 AM – 7 PM",
  early: "Office  9:30 AM – 6 PM",
};

const EX_STAGES = [
  [14, "10 min", "Brisk Walk", "10 min Brisk Walk (brisk pace to raise heart rate)"],
  [28, "15 min", "Walk + Bodyweight Lite", "10 min Brisk Walk + 5 min Bodyweight (10 Squats, 5 Pushups, 20s Plank)"],
  [42, "20 min", "Walk + Bodyweight Mod", "15 min Brisk Walk + 5 min Bodyweight (15 Squats, 8 Pushups, 30s Plank)"],
  [56, "25 min", "Structured Bodyweight", "3 Sets of: 10 Squats, 10 Pushups, 10 Lunges, 45s Plank"],
  [66, "30 min", "Full Routine", "4 Sets of: 15 Squats, 12 Pushups, 12 Lunges, 60s Plank"],
];
const getEx = (n) => EX_STAGES.find(([d]) => (n || 1) <= d) || EX_STAGES[4];

const DEEP_OPTS = ["Google Ads Learning", "App Dev", "Client Hunting (Creative)", "Rest"];
const EVE_OPTS  = ["Client Hunting (Mechanical)", "Review & Reflect", "Rest"];
const COMMUTE_OPTS = [
  "Podcast/Audiobook (Learning)",
  "Decompress/Mindfulness (Rest)",
  "Review Daily Plan (Preparation)",
  "Rest"
];

const gradeOf = (p) =>
  p >= 0.9  ? { g: "A", l: "Locked In",    c: "#059669", bg: "#0596690f" } :
  p >= 0.75 ? { g: "B", l: "Solid Week",   c: "#b45309", bg: "#b453090f" } :
  p >= 0.60 ? { g: "C", l: "Slipping",     c: "#d97706", bg: "#d977060f" } :
  p >= 0.45 ? { g: "D", l: "Rough Week",   c: "#d97706", bg: "#d977060f" } :
              { g: "F", l: "Reset Needed", c: "#e11d48", bg: "#e11d480f" };

// Timezone-safe string to Date conversion (local time at 00:00:00)
const parseLocalDate = (str) => {
  if (!str) return new Date();
  if (str instanceof Date) return str;
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
};

// Use LOCAL date string to avoid UTC offset issues
const toKey = (d) => {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    return d;
  }
  const date = d instanceof Date ? d : parseLocalDate(d);
  const y  = date.getFullYear();
  const m  = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};

const addM = (t, mins) => {
  const clean = (t || "04:00").split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  const tot = (((h * 60 + m + mins) % 1440) + 1440) % 1440;
  return `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
};

const fmt = (t) => {
  if (!t) return "";
  const clean = (t || "").split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  if (isNaN(h)) return "";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

const splitTime = (tStr) => {
  const formatted = fmt(tStr);
  if (!formatted) return { hm: "", ampm: "" };
  const [hm, ampm] = formatted.split(" ");
  return { hm, ampm };
};

const weekDays = () => {
  const now = new Date();
  const offset = (now.getDay() + 1) % 7;
  const sat = new Date(now);
  sat.setDate(now.getDate() - offset);
  sat.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sat);
    d.setDate(sat.getDate() + i);
    return d;
  });
};

const timeToMins = (tStr) => {
  const clean = (tStr || "00:00").split(" ")[0];
  const [h, m] = clean.split(":").map(Number);
  return h * 60 + m;
};

// Find current active block & countdown
const getActiveBlockInfo = (blocks, now) => {
  if (!blocks || blocks.length === 0) return null;
  const curMins = now.getHours() * 60 + now.getMinutes();
  
  // Sort blocks chronologically
  const sorted = [...blocks].sort((a, b) => timeToMins(a.t) - timeToMins(b.t));
  
  let active = null;
  let next = null;
  let minsRemaining = 0;
  
  if (curMins < timeToMins(sorted[0].t)) {
    // Before first block (Sleep is active)
    active = sorted[sorted.length - 1];
    next = sorted[0];
    minsRemaining = timeToMins(next.t) - curMins;
  } else if (curMins >= timeToMins(sorted[sorted.length - 1].t)) {
    // After last block (Sleep is active)
    active = sorted[sorted.length - 1];
    next = sorted[0];
    minsRemaining = (1440 - curMins) + timeToMins(next.t);
  } else {
    // Interval check
    for (let i = 0; i < sorted.length - 1; i++) {
      const start = timeToMins(sorted[i].t);
      const end = timeToMins(sorted[i + 1].t);
      if (curMins >= start && curMins < end) {
        active = sorted[i];
        next = sorted[i + 1];
        minsRemaining = end - curMins;
        break;
      }
    }
  }
  
  if (!active) {
    active = sorted[0];
    next = sorted[1];
    minsRemaining = 0;
  }
  
  return { active, next, minsRemaining };
};

/* ─────────────────────────────────────────
   BLOCK BUILDER
───────────────────────────────────────── */
const buildBlocks = (dayType, prayers, dayNum, deepWork, evening, commuteLeave, commuteHome, deepGoal, eveGoal) => {
  const P       = prayers || {};
  const fajr    = (P.Fajr    || "04:05").split(" ")[0];
  const dhuhr   = (P.Dhuhr   || "11:55").split(" ")[0];
  const asr     = (P.Asr     || "16:35").split(" ")[0];
  const maghrib = (P.Maghrib || "18:38").split(" ")[0];
  const isha    = (P.Isha    || "20:05").split(" ")[0];
  const sleepT  = addM(fajr, -360);
  const [, exDur, exType, exDetail] = getEx(dayNum);

  const M = [
    { id:"sleep",    t:sleepT,          label:"Night Sleep / Wake up", sub:`4 cycles · 6 hrs · ${fmt(sleepT)}`,  icon:"😴", w:3, track:true  },
    { id:"wake",     t:fajr,            label:"Wake · Brush · Wudu",  sub:"Brush teeth before leaving",         icon:"🌙", w:0, track:false },
    { id:"fajr",     t:fajr,            label:"Fajr — at Mosque",     sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"hydrate",  t:addM(fajr,45),   label:"Return · Hydrate",     sub:"Water + Dates (Sunnah)",              icon:"💧", w:1, track:true  },
    { id:"exercise", t:addM(fajr,50),   label:"Exercise",             sub:`${exDur} · ${exDetail}`,             icon:"🏃", w:2, track:true  },
    { id:"shower",   t:addM(fajr,65),   label:"Shower",               sub:"After exercise",                     icon:"🚿", w:0, track:false },
    { id:"bfast",    t:addM(fajr,85),   label:"Breakfast",            sub:"",                                   icon:"🍳", w:1, track:true  },
    { id:"deepWork", t:"06:00",         label:deepWork || "Deep Work",sub:deepWork ? "6:00 – 8:30 AM" : "Tap Assign →", icon:"🧠", w:2, track:true, assign:"deep", goal: deepGoal },
  ];

  if (dayType === "free") return [
    ...M,
    { id:"rest1",   t:"11:00",           label:"Protected Rest",        sub:"Non-negotiable. No work.",           icon:"🛋️", w:0, track:false },
    { id:"jumuah",  t:"13:00",           label:"Jumu'ah Prayer",        sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"wife_q",  t:"14:00",           label:"Quality Time — Wife",   sub:"",                                   icon:"💑", w:2, track:true  },
    { id:"asr",     t:asr,               label:"Asr",                   sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"maghrib", t:maghrib,           label:"Maghrib",               sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"dinner",  t:addM(maghrib,30),  label:"Dinner",                sub:"",                                   icon:"🍽️", w:1, track:true  },
    { id:"rest2",   t:"19:30",           label:"Protected Evening Rest", sub:"No work tonight",                   icon:"🌿", w:0, track:false },
    { id:"isha",    t:isha,              label:"Isha",                  sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
  ];

  const tail = dayType === "long" ? [
    { id:"buffer",  t:"08:30",           label:"Buffer · Prep",         sub:"Review, plan, light tasks",          icon:"📋", w:0, track:false },
    { id:"leave",   t:"10:30",           label:"Leave for Office",      sub:commuteLeave ? `Commute · ${commuteLeave}` : "30 min commute · Tap Assign →", icon:"🚗", w:1, track:true, assign:"commute_leave" },
    { id:"office",  t:"11:00",           label:"Office",                sub:"11:00 AM – 7:00 PM",                 icon:"💼", w:0, track:false },
    { id:"dhuhr",   t:dhuhr,             label:"Dhuhr — at Office",     sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"asr",     t:asr,               label:"Asr — at Office",       sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"maghrib", t:maghrib,           label:"Maghrib — at Office",   sub:"Pray before leaving",                icon:"🕌", w:4, track:true,  prayer:true },
    { id:"home",    t:"19:00",           label:"Head Home",             sub:commuteHome ? `Commute · ${commuteHome}` : "~30 min commute · Tap Assign →", icon:"🚗", w:1, track:true, assign:"commute_home" },
    { id:"dinner",  t:"19:30",           label:"Dinner",                sub:"",                                   icon:"🍽️", w:1, track:true  },
    { id:"wifeT",   t:"20:00",           label:"Wife Time",             sub:"30 min — intentional",               icon:"💑", w:2, track:true  },
    { id:"isha",    t:isha,              label:"Isha",                  sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"eveBlk",  t:"20:30",           label:evening || "Evening Block", sub:evening ? "" : "Tap Assign →",    icon:"🌙", w:2, track:true,  assign:"evening", goal: eveGoal },
    { id:"wndwn",   t:"21:15",           label:"Wind Down",             sub:"Screen off, decompress",             icon:"📵", w:0, track:false },
  ] : [
    { id:"getready",t:"08:30",           label:"Get Ready",             sub:"",                                   icon:"👔", w:0, track:false },
    { id:"leave",   t:"09:00",           label:"Leave for Office",      sub:commuteLeave ? `Commute · ${commuteLeave}` : "30 min commute · Tap Assign →", icon:"🚗", w:1, track:true, assign:"commute_leave" },
    { id:"office",  t:"09:30",           label:"Office",                sub:"9:30 AM – 6:00 PM",                  icon:"💼", w:0, track:false },
    { id:"dhuhr",   t:dhuhr,             label:"Dhuhr — at Office",     sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"asr",     t:asr,               label:"Asr — at Office",       sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"home",    t:"18:00",           label:"Head Home",             sub:commuteHome ? `Commute · ${commuteHome}` : "~30 min commute · Tap Assign →", icon:"🚗", w:1, track:true, assign:"commute_home" },
    { id:"maghrib", t:maghrib,           label:"Maghrib",               sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"dinner",  t:"19:00",           label:"Dinner",                sub:"",                                   icon:"🍽️", w:1, track:true  },
    { id:"wifeT",   t:"19:30",           label:"Wife Time",             sub:"30 min — intentional",               icon:"💑", w:2, track:true  },
    { id:"isha",    t:isha,              label:"Isha",                  sub:"",                                   icon:"🕌", w:4, track:true,  prayer:true },
    { id:"eveBlk",  t:"20:20",           label:evening || "Evening Block", sub:evening ? "" : "Tap Assign →",    icon:"🌙", w:2, track:true,  assign:"evening", goal: eveGoal },
    { id:"wndwn",   t:"21:15",           label:"Wind Down",             sub:"Screen off, decompress",             icon:"📵", w:0, track:false },
  ];

  return [...M, ...tail];
};

/* ─────────────────────────────────────────
   SCORE + STATUS
───────────────────────────────────────── */
const calcScore = (blocks, trk) => {
  const tb  = blocks.filter(b => b.track && b.w > 0);
  const max = tb.reduce((s, b) => s + b.w, 0);
  const got = tb.filter(b => trk?.[b.id] === "done").reduce((s, b) => s + b.w, 0);
  return { got, max, pct: max ? got / max : 0 };
};

const STATUSES = ["", "done", "skipped", "missed"];
const nextSt   = (s) => STATUSES[(STATUSES.indexOf(s) + 1) % STATUSES.length];

const ST = {
  done:    { bg:"rgba(16, 185, 129, 0.08)", border:"transparent", fg:"#10b981", btn:"✓  Done"   },
  skipped: { bg:"rgba(217, 119, 6, 0.08)", border:"transparent", fg:"#d97706", btn:"⊘  Skip"   },
  missed:  { bg:"rgba(244, 63, 94, 0.08)", border:"transparent", fg:"#f43f5e", btn:"✗  Missed" },
  "":      { bg:"rgba(15, 23, 42, 0.03)", border:"transparent", fg:"#64748b", btn:"Mark"  },
};

/* ─────────────────────────────────────────
   STYLES (inline Fabulous theme)
───────────────────────────────────────── */
const C = {
  bg:       "linear-gradient(180deg, #fffcf6 0%, #edf1f9 100%)",
  surface:  "#ffffff",       // tactile floating card bg
  card:     "#ffffff",
  border:   "rgba(15, 23, 42, 0.04)", // extremely faint outline
  text:     "#0f172a",       // slate 900 primary text
  muted:    "#64748b",       // slate 500 secondary text
  dim:      "#e2e8f0",       // slate 200 light background
  indigo:   "#6366f1",       // violet 600 indigo accent
  indigoBg: "rgba(99, 102, 241, 0.05)",
  green:    "#10b981",       // emerald 600 green
  greenBg:  "rgba(16, 185, 129, 0.05)",
  rose:     "#f43f5e",       // rose 600 missed color
  amber:    "#d97706",       // amber 600 skipped color
};

/* ─────────────────────────────────────────
   MAIN APP
───────────────────────────────────────── */
export default function App() {
  useFonts();
  const [tab,      setTab]      = useState("today");
  const [prayers,  setPrayers]  = useState({});
  const [jStart,   setJStart]   = useState(null);
  const [assigns,  setAssigns]  = useState({});
  const [tracking, setTracking] = useState({});
  const [custDeep, setCustDeep] = useState([]);
  const [custEve,  setCustEve]  = useState([]);
  const [custCommute, setCustCommute] = useState([]);
  const [reflections, setReflections] = useState({});
  const [loading,  setLoading]  = useState(true);
  
  // Custom Settings States
  const [latitude, setLatitude]   = useState(LAT_DEFAULT);
  const [longitude, setLongitude] = useState(LNG_DEFAULT);
  const [method, setMethod]       = useState(P_METHOD_DEFAULT);
  
  // State for initial load start date selector
  const [needsStartPrompt, setNeedsStartPrompt] = useState(false);

  // Live countdown timer state
  const [currentTime, setCurrentTime] = useState(new Date());

  const [selDay,   setSelDay]   = useState(toKey(new Date()));
  const [modal,    setModal]    = useState(null);
  const [custIn,   setCustIn]   = useState("");

  // Update live time
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  // Load storage
  useEffect(() => {
    (async () => {
      const g = async (k) => { 
        try { 
          const r = await window.storage.get(k); 
          return r?.value ?? null; 
        } catch { 
          return null; 
        } 
      };
      try {
        const [js, as, tr, cd, ce, latVal, lngVal, pmethodVal, reflVal, cc] = await Promise.all(
          ["jstart","assigns","tracking","custDeep","custEve","lat","lng","pmethod","reflections","custCommute"].map(g)
        );
        
        if (js) {
          setJStart(js);
        } else {
          setNeedsStartPrompt(true);
        }
        
        if (as) setAssigns(JSON.parse(as));
        if (tr) setTracking(JSON.parse(tr));
        if (cd) setCustDeep(JSON.parse(cd));
        if (ce) setCustEve(JSON.parse(ce));
        if (cc) setCustCommute(JSON.parse(cc));
        if (reflVal) setReflections(JSON.parse(reflVal));
        
        if (latVal) setLatitude(parseFloat(latVal));
        if (lngVal) setLongitude(parseFloat(lngVal));
        if (pmethodVal) setMethod(parseInt(pmethodVal, 10));
      } catch (err) { 
        setNeedsStartPrompt(true);
      }
      setLoading(false);
    })();
  }, []);

  // Fetch prayer times
  useEffect(() => {
    (async () => {
      try {
        const now = new Date();
        const months = [{ y: now.getFullYear(), m: now.getMonth() + 1 }];
        if (now.getDate() > 22) {
          const n = new Date(now.getFullYear(), now.getMonth() + 1, 1);
          months.push({ y: n.getFullYear(), m: n.getMonth() + 1 });
        }
        const all = {};
        for (const { y, m } of months) {
          const res  = await fetch(`https://api.aladhan.com/v1/calendar/${y}/${m}?latitude=${latitude}&longitude=${longitude}&method=${method}`);
          const data = await res.json();
          if (data.code === 200) data.data.forEach(day => {
            const [dd, mm, yy] = day.date.gregorian.date.split("-");
            all[`${yy}-${mm}-${dd}`] = {
              Fajr: day.timings.Fajr, Dhuhr: day.timings.Dhuhr,
              Asr:  day.timings.Asr,  Maghrib: day.timings.Maghrib,
              Isha: day.timings.Isha,
            };
          });
        }
        setPrayers(all);
      } catch (e) { 
        console.error("Prayer fetch error", e); 
      }
    })();
  }, [latitude, longitude, method]);

  const dayNum = useCallback((dk) => {
    if (!jStart) return 1;
    const t1 = parseLocalDate(dk).getTime();
    const t2 = parseLocalDate(jStart).getTime();
    return Math.max(1, Math.floor((t1 - t2) / 86400000) + 1);
  }, [jStart]);

  const getBlocks = useCallback((dk) => {
    const asgn = assigns[dk] || {};
    return buildBlocks(
      getDayType(parseLocalDate(dk)), 
      prayers[dk], 
      dayNum(dk), 
      asgn.deepWork, 
      asgn.eveningBlock,
      asgn.commuteLeave,
      asgn.commuteHome,
      asgn.deepWorkGoal,
      asgn.eveningGoal
    );
  }, [prayers, assigns, dayNum]);

  const setTrack = useCallback((dk, bid, st) => {
    setTracking(prev => {
      const next = { ...prev, [dk]: { ...(prev[dk] || {}), [bid]: st } };
      window.storage.set("tracking", JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const doAssign = useCallback((dk, key, val) => {
    if (!val.trim()) return;
    setAssigns(prev => {
      const next = { ...prev, [dk]: { ...(prev[dk] || {}), [key]: val } };
      window.storage.set("assigns", JSON.stringify(next)).catch(() => {});
      return next;
    });
    setModal(null); 
    setCustIn("");
  }, []);

  const handleGoalChange = useCallback((dk, bid, val) => {
    setAssigns(prev => {
      const key = bid === "deepWork" ? "deepWorkGoal" : "eveningGoal";
      const next = { ...prev, [dk]: { ...(prev[dk] || {}), [key]: val } };
      window.storage.set("assigns", JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const handleReflectionChange = useCallback((dk, field, val) => {
    setReflections(prev => {
      const next = { ...prev, [dk]: { ...(prev[dk] || {}), [field]: val } };
      window.storage.set("reflections", JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const addCust = useCallback((type, val) => {
    if (!val.trim()) return;
    if (type === "deep") {
      const n = [...custDeep, val.trim()];
      setCustDeep(n);
      window.storage.set("custDeep", JSON.stringify(n)).catch(() => {});
    } else if (type === "evening") {
      const n = [...custEve, val.trim()];
      setCustEve(n);
      window.storage.set("custEve", JSON.stringify(n)).catch(() => {});
    } else {
      const n = [...custCommute, val.trim()];
      setCustCommute(n);
      window.storage.set("custCommute", JSON.stringify(n)).catch(() => {});
    }
  }, [custDeep, custEve, custCommute]);

  // Handle restoring backup data
  const handleRestore = useCallback((backupStr) => {
    try {
      const data = JSON.parse(backupStr);
      if (data.jstart) {
        setJStart(data.jstart);
        window.storage.set("jstart", data.jstart).catch(() => {});
      }
      if (data.assigns) {
        setAssigns(data.assigns);
        window.storage.set("assigns", JSON.stringify(data.assigns)).catch(() => {});
      }
      if (data.tracking) {
        setTracking(data.tracking);
        window.storage.set("tracking", JSON.stringify(data.tracking)).catch(() => {});
      }
      if (data.custDeep) {
        setCustDeep(data.custDeep);
        window.storage.set("custDeep", JSON.stringify(data.custDeep)).catch(() => {});
      }
      if (data.custEve) {
        setCustEve(data.custEve);
        window.storage.set("custEve", JSON.stringify(data.custEve)).catch(() => {});
      }
      if (data.custCommute) {
        setCustCommute(data.custCommute);
        window.storage.set("custCommute", JSON.stringify(data.custCommute)).catch(() => {});
      }
      if (data.reflections) {
        setReflections(data.reflections);
        window.storage.set("reflections", JSON.stringify(data.reflections)).catch(() => {});
      }
      if (data.lat) {
        setLatitude(data.lat);
        window.storage.set("lat", String(data.lat)).catch(() => {});
      }
      if (data.lng) {
        setLongitude(data.lng);
        window.storage.set("lng", String(data.lng)).catch(() => {});
      }
      if (data.pmethod) {
        setMethod(data.pmethod);
        window.storage.set("pmethod", String(data.pmethod)).catch(() => {});
      }
      alert("Restore successful!");
      return true;
    } catch (e) {
      alert("Invalid backup format!");
      return false;
    }
  }, []);

  // Callback to set jStart from modal
  const handleSelectStartDate = (dateStr) => {
    setJStart(dateStr);
    window.storage.set("jstart", dateStr).catch(() => {});
    setNeedsStartPrompt(false);
  };

  if (loading) return (
    <div style={{ minHeight:"100vh", background:"#fffcf6", display:"flex", alignItems:"center", justifyContent:"center", flexDirection:"column", gap:12 }}>
      <div style={{ fontSize:48 }}>🌙</div>
      <p style={{ color:C.muted, fontSize:14, fontWeight:500 }}>Setting up your day...</p>
    </div>
  );

  // Show date prompt modal if needsStartPrompt is true
  if (needsStartPrompt) {
    return (
      <StartPromptModal onSelect={handleSelectStartDate} />
    );
  }

  const todayKey   = toKey(new Date());
  const todayBlks  = getBlocks(todayKey);
  const todayTrk   = tracking[todayKey] || {};
  const todayScore = calcScore(todayBlks, todayTrk);
  const dn         = dayNum(todayKey);

  return (
    <div style={{ minHeight:"100vh", maxWidth:430, margin:"0 auto", display:"flex", flexDirection:"column", position:"relative" }}>
      <div style={{ flex:1, overflowY:"auto", paddingBottom:96 }}>
        {tab === "today"   && (
          <TodayView   
            dk={todayKey} 
            blocks={todayBlks} 
            trk={todayTrk} 
            sc={todayScore} 
            dn={dn} 
            onToggle={(bid) => setTrack(todayKey, bid, nextSt(todayTrk[bid] || ""))} 
            onAssign={(t) => setModal({ dk: todayKey, type: t })}
            currentTime={currentTime}
            onChangeGoal={handleGoalChange}
            reflections={reflections}
            onChangeReflection={handleReflectionChange}
          />
        )}
        {tab === "week"    && <WeekView    selDay={selDay} setSelDay={setSelDay} getBlocks={getBlocks} tracking={tracking} dayNum={dayNum} onToggle={(dk, bid) => setTrack(dk, bid, nextSt((tracking[dk] || {})[bid] || ""))} onAssign={(dk, t) => setModal({ dk, type: t })} />}
        {tab === "journey" && <JourneyView dn={dn} jStart={jStart} tracking={tracking} getBlocks={getBlocks} dayNum={dayNum} />}
        {tab === "settings" && (
          <SettingsView
            jStart={jStart}
            onChangeJStart={(v) => {
              setJStart(v);
              window.storage.set("jstart", v).catch(() => {});
            }}
            latitude={latitude}
            setLatitude={setLatitude}
            longitude={longitude}
            setLongitude={setLongitude}
            method={method}
            setMethod={setMethod}
            onSaveLocation={(lat, lng, meth) => {
              window.storage.set("lat", String(lat)).catch(() => {});
              window.storage.set("lng", String(lng)).catch(() => {});
              window.storage.set("pmethod", String(meth)).catch(() => {});
              alert("Location settings saved!");
            }}
            tracking={tracking}
            assigns={assigns}
            custDeep={custDeep}
            custEve={custEve}
            custCommute={custCommute}
            reflections={reflections}
            onRestore={handleRestore}
          />
        )}
      </div>

      {/* Floating Bottom Nav */}
      <div style={{ 
        position:"fixed", 
        bottom:16, 
        left:"50%", 
        transform:"translateX(-50%)", 
        width:"calc(100% - 32px)", 
        maxWidth:398, 
        background:"rgba(255, 255, 255, 0.85)", 
        backdropFilter:"blur(20px)",
        WebkitBackdropFilter:"blur(20px)",
        border:`1px solid rgba(15, 23, 42, 0.04)`, 
        borderRadius:24,
        display:"flex", 
        boxShadow: "0 10px 30px rgba(15, 23, 42, 0.06)",
        zIndex:10 
      }}>
        {[
          { id:"today", icon:"📅", label:"Today" }, 
          { id:"week", icon:"🗓️", label:"Week" }, 
          { id:"journey", icon:"🚀", label:"Journey" },
          { id:"settings", icon:"⚙️", label:"Settings" }
        ].map(t => {
          const isActive = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ 
                flex:1, 
                padding:"10px 0 8px", 
                display:"flex", 
                flexDirection:"column", 
                alignItems:"center", 
                gap:2, 
                background:"none", 
                border:"none", 
                cursor:"pointer", 
                color: isActive ? C.indigo : C.muted, 
                transition:"color .15s",
                outline:"none" 
              }}>
              <span style={{ fontSize:18, opacity: isActive ? 1 : 0.7 }}>{t.icon}</span>
              <span style={{ fontSize:9, fontWeight:700, letterSpacing:".3px" }}>{t.label}</span>
              <span style={{ 
                width:4, 
                height:4, 
                borderRadius:"50%", 
                background: isActive ? C.indigo : "transparent",
                transition:"background .15s"
              }}/>
            </button>
          );
        })}
      </div>

      {/* Modal */}
      {modal && (
        <AssignModal
          type={modal.type}
          current={
            modal.type === "deep" ? (assigns[modal.dk] || {}).deepWork :
            modal.type === "evening" ? (assigns[modal.dk] || {}).eveningBlock :
            modal.type === "commute_leave" ? (assigns[modal.dk] || {}).commuteLeave :
            (assigns[modal.dk] || {}).commuteHome
          }
          opts={
            modal.type === "deep" ? [...DEEP_OPTS, ...custDeep] :
            modal.type === "evening" ? [...EVE_OPTS, ...custEve] :
            [...COMMUTE_OPTS, ...custCommute]
          }
          custIn={custIn} 
          setCustIn={setCustIn}
          onSel={(v) => {
            const key = 
              modal.type === "deep" ? "deepWork" :
              modal.type === "evening" ? "eveningBlock" :
              modal.type === "commute_leave" ? "commuteLeave" :
              "commuteHome";
            doAssign(modal.dk, key, v);
          }}
          onCust={() => {
            const key = 
              modal.type === "deep" ? "deepWork" :
              modal.type === "evening" ? "eveningBlock" :
              modal.type === "commute_leave" ? "commuteLeave" :
              "commuteHome";
            addCust(modal.type, custIn); 
            doAssign(modal.dk, key, custIn.trim()); 
          }}
          onClose={() => { setModal(null); setCustIn(""); }}
        />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   TODAY VIEW
───────────────────────────────────────── */
function TodayView({ 
  dk, blocks, trk, sc, dn, onToggle, onAssign, currentTime, 
  onChangeGoal, reflections, onChangeReflection 
}) {
  const d   = parseLocalDate(dk);
  const col = sc.pct >= .9 ? C.green : sc.pct >= .75 ? C.amber : sc.pct >= .6 ? C.amber : sc.pct >= .45 ? "#fb923c" : C.indigo;

  // Custom greeting based on time of day
  const getGreeting = () => {
    const hours = currentTime.getHours();
    if (hours < 12) return "Rise & Shine";
    if (hours < 18) return "Good Afternoon";
    return "Wind Down";
  };

  return (
    <div style={{ padding:"28px 16px 24px" }}>
      {/* Header */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-end", marginBottom:24 }}>
        <div>
          <div style={{ fontSize:24, fontWeight:800, color:C.text, letterSpacing:"-0.5px" }}>{getGreeting()}</div>
          <div style={{ fontSize:12, color:C.muted, marginTop:4, fontWeight:500 }}>
            {DAYS_F[d.getDay()]} · Day {dn} of {JOURNEY_TOTAL}
          </div>
          <div style={{ fontSize:10, color:C.indigo, marginTop:3, fontWeight:700, letterSpacing:0.5 }}>
            {TYPE_LABEL[getDayType(d)].toUpperCase()} &nbsp;·&nbsp; {sc.got}/{sc.max} PTS
          </div>
        </div>
        {/* Score ring */}
        <div style={{ position:"relative", width:48, height:48, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <svg style={{ position:"absolute", width:48, height:48, transform:"rotate(-90deg)" }} viewBox="0 0 52 52">
            <circle cx="26" cy="26" r="23" fill="none" stroke="rgba(15, 23, 42, 0.03)" strokeWidth="3.5"/>
            <circle cx="26" cy="26" r="23" fill="none" stroke={col} strokeWidth="3.5"
              strokeDasharray={2 * Math.PI * 23} strokeDashoffset={2 * Math.PI * 23 * (1 - sc.pct)}
              strokeLinecap="round" style={{ transition:"stroke-dashoffset .6s ease" }}/>
          </svg>
          <span style={{ fontSize:10, fontWeight:800, color:C.text }}>{Math.round(sc.pct * 100)}%</span>
        </div>
      </div>

      {/* Now & Next Banner */}
      <ActiveBlockBanner blocks={blocks} currentTime={currentTime} />

      {/* Timeline Container */}
      <div style={{ position: "relative", paddingLeft: 0, marginTop: 14 }}>
        {/* Timeline Path (Walking Trail) */}
        <div style={{
          position: "absolute",
          left: 71, // Aligns with node center (42 time + 14 gap + 15 node-radius = 71px)
          top: 14,
          bottom: 14,
          width: 0,
          borderLeft: "3px dashed rgba(99, 102, 241, 0.12)",
        }}/>
        
        {/* Blocks */}
        <div style={{ display:"flex", flexDirection:"column", gap:18 }}>
          {blocks.map(b => (
            <Block key={b.id} b={b} st={trk[b.id] || ""}
              onToggle={() => onToggle(b.id)}
              onAssign={() => onAssign(b.assign)}
              onChangeGoal={(bid, val) => onChangeGoal(dk, bid, val)} />
          ))}
        </div>
      </div>

      {/* Reflections */}
      <ReflectionCard dk={dk} reflections={reflections} onChangeReflection={onChangeReflection} />
    </div>
  );
}

/* ─────────────────────────────────────────
   ACTIVE BLOCK BANNER (NOW & NEXT)
───────────────────────────────────────── */
function ActiveBlockBanner({ blocks, currentTime }) {
  const info = getActiveBlockInfo(blocks, currentTime);
  if (!info || !info.active) return null;
  
  const { active, next, minsRemaining } = info;
  const hRemaining = Math.floor(minsRemaining / 60);
  const mRemaining = minsRemaining % 60;
  const timeStr = hRemaining > 0 
    ? `${hRemaining}h ${mRemaining}m` 
    : `${mRemaining}m`;
    
  return (
    <div style={{
      background: "rgba(255, 255, 255, 0.8)",
      backdropFilter: "blur(12px)",
      WebkitBackdropFilter: "blur(12px)",
      borderRadius: 20,
      padding: "12px 16px",
      marginBottom: 20,
      boxShadow: "0 8px 30px rgba(15, 23, 42, 0.03)",
      border: "1px solid rgba(15, 23, 42, 0.02)",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 16 }}>{active.icon}</span>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 9, fontWeight: 800, color: C.indigo, letterSpacing: 1 }}>NOW ACTIVE</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.text, lineHeight: 1.2 }}>
            {active.label.split(" · ")[0]}
          </span>
        </div>
      </div>
      <div style={{ textAlign: "right" }}>
        <span style={{ fontSize: 9, fontWeight: 800, color: C.rose, letterSpacing: 1 }}>COUNTDOWN</span>
        <div style={{ fontSize: 14, fontWeight: 800, color: C.rose }}>
          {timeStr}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   BLOCK
───────────────────────────────────────── */
function Block({ b, st, onToggle, onAssign, onChangeGoal }) {
  const s          = ST[st] || ST[""];
  const isUnassign = b.assign && (b.sub?.startsWith("Tap") || b.sub?.endsWith("Tap Assign →"));
  
  const bgCard     = b.prayer ? C.greenBg : isUnassign ? C.indigoBg : C.surface;
  const bdCard     = b.prayer ? (st === "done" ? "rgba(16, 185, 129, 0.2)" : "rgba(16, 185, 129, 0.08)") : isUnassign ? "rgba(99, 102, 241, 0.12)" : C.border;

  // Spherical node gradients mimicking Fabulous
  const bgNode     = st === "done" ? "linear-gradient(135deg, #34d399, #059669)" : 
                     st === "missed" ? "linear-gradient(135deg, #fda4af, #f43f5e)" : 
                     st === "skipped" ? "linear-gradient(135deg, #fde047, #d97706)" : 
                     "#ffffff";
  const bdNode     = st ? "none" : "rgba(99, 102, 241, 0.15)";
  const shNode     = st === "done" ? "0 4px 12px rgba(16, 185, 129, 0.25)" : 
                     st === "missed" ? "0 4px 12px rgba(244, 63, 94, 0.25)" : 
                     st === "skipped" ? "0 4px 12px rgba(217, 119, 6, 0.2)" : 
                     "0 2px 8px rgba(15, 23, 42, 0.05)";

  const isWifeTime = b.id === "wife_q" || b.id === "wifeT";
  const { hm, ampm } = splitTime(b.t);

  return (
    <div style={{ 
      display: "flex", 
      gap: 14, 
      alignItems: "flex-start",
      opacity: (!b.track && !b.assign) ? 0.45 : 1,
      transition: "opacity .2s" 
    }}>
      {/* Time column */}
      <div style={{ width: 42, textAlign: "right", flexShrink: 0, marginTop: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: C.text, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{hm}</div>
        <div style={{ fontSize: 8.5, color: C.muted, fontWeight: 700, textTransform: "uppercase", marginTop: 1 }}>{ampm}</div>
      </div>

      {/* Timeline Node (Stone) */}
      <div style={{ 
        width: 30, height: 30, borderRadius: "50%", background: bgNode, 
        border: bdNode === "none" ? "none" : `2px solid ${bdNode}`, display: "flex", alignItems: "center", 
        justifyContent: "center", fontSize: 14, zIndex: 2, flexShrink: 0, marginTop: 8,
        boxShadow: shNode
      }}>
        {st === "done" ? (
          <span style={{ color: "#fff", fontSize: 12, fontWeight: 900 }}>✓</span>
        ) : b.icon}
      </div>

      {/* Right Content Card (Fabulous floating paper) */}
      <div style={{
        background: bgCard,
        border: b.prayer || isUnassign ? `1px solid ${bdCard}` : "none",
        borderRadius: 20,
        padding: "14px 16px",
        flex: 1,
        minWidth: 0,
        boxShadow: "0 10px 30px rgba(15, 23, 42, 0.04)"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "space-between", width: "100%" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: isUnassign ? C.indigo : b.prayer ? C.green : C.text, lineHeight: 1.4 }}>
              {b.label}
            </div>
            {b.sub && (
              <div style={{ fontSize: 11, color: isUnassign ? "#4f46e5aa" : b.prayer ? "#10b981aa" : C.muted, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {b.sub}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 4, alignItems: "center", flexShrink: 0 }}>
            {b.assign && (
              <button onClick={onAssign} style={{
                padding: "6px 12px", borderRadius: 10, fontSize: 10.5, fontWeight: 700, cursor: "pointer", border: "none",
                background: isUnassign ? C.indigo : C.dim,
                color: isUnassign ? "#fff" : C.muted,
                transition: "all .15s",
                outline: "none"
              }}>
                {isUnassign ? "Assign" : "↻"}
              </button>
            )}
            {b.track && (
              <button onClick={onToggle} style={{
                padding: "6px 12px", borderRadius: 10, fontSize: 10.5, fontWeight: 700, cursor: "pointer",
                background: s.bg, border: "none", color: s.fg,
                transition: "all .15s", minWidth: 58, textAlign: "center",
                outline: "none"
              }}>
                {s.btn.replace("✓  ", "").replace("⊘  ", "").replace("✗  ", "")}
              </button>
            )}
          </div>
        </div>

        {/* Goal Input for Deep Work & Evening Blocks */}
        {b.goal !== undefined && !isUnassign && (
          <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 10.5, color: C.amber, fontWeight: 800 }}>🎯 Goal:</span>
            {onChangeGoal ? (
              <input
                type="text"
                value={b.goal || ""}
                onChange={e => onChangeGoal(b.id, e.target.value)}
                placeholder="Outcome details..."
                style={{
                  flex: 1,
                  background: "rgba(15, 23, 42, 0.02)",
                  border: "none",
                  borderRadius: 8,
                  padding: "4px 8px",
                  color: C.text,
                  fontSize: 11,
                  outline: "none"
                }}
              />
            ) : (
              <span style={{ fontSize: 11, color: C.muted, fontStyle: "italic" }}>{b.goal || "None set"}</span>
            )}
          </div>
        )}

        {/* Actionable Wife Time prompts */}
        {isWifeTime && (st !== "done") && (
          <div style={{ 
            marginTop: 10, 
            paddingTop: 10, 
            borderTop: `1px solid rgba(15, 23, 42, 0.04)`,
            display: "flex", 
            flexDirection: "column", 
            gap: 4 
          }}>
            <div style={{ fontSize: 9, color: C.indigo, fontWeight: 800, letterSpacing: 0.5 }}>QUALITY CONVERSATION RULES:</div>
            <div style={{ fontSize: 10, color: C.muted, display: "flex", gap: 4 }}>
              <span>📵</span> <span>Screens off & out of sight.</span>
            </div>
            <div style={{ fontSize: 10, color: C.muted, display: "flex", gap: 4 }}>
              <span>💬</span> <span>Ask deep questions & share details.</span>
            </div>
            <div style={{ fontSize: 10, color: C.muted, display: "flex", gap: 4 }}>
              <span>👂</span> <span>Listen closely (no quick solutions).</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   WEEK VIEW
───────────────────────────────────────── */
function WeekView({ selDay, setSelDay, getBlocks, tracking, dayNum, onToggle, onAssign }) {
  const wDays    = weekDays();
  const todayKey = toKey(new Date());
  const selDate  = parseLocalDate(selDay);
  const selBlks  = getBlocks(selDay);
  const selTrk   = tracking[selDay] || {};
  const selSc    = calcScore(selBlks, selTrk);

  return (
    <div style={{ padding:"28px 0 24px" }}>
      <div style={{ padding:"0 16px", marginBottom:16 }}>
        <div style={{ fontSize:22, fontWeight:800, color:C.text }}>This Week</div>
      </div>

      {/* Day pills */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:4, padding:"0 16px", marginBottom:20 }}>
        {wDays.map(day => {
          const dk   = toKey(day);
          const sc   = calcScore(getBlocks(dk), tracking[dk] || {});
          const g    = gradeOf(sc.pct);
          const isTd = dk === todayKey;
          const isSl = dk === selDay;
          return (
            <button key={dk} onClick={() => setSelDay(dk)} style={{
              background: isSl ? C.indigoBg : C.surface,
              border: isSl ? `1.5px solid ${C.indigo}` : "none",
              borderRadius:12, padding:"8px 0",
              display:"flex", flexDirection:"column", alignItems:"center", gap:3,
              cursor:"pointer", transition:"all .15s",
              boxShadow: isSl ? "none" : "0 4px 12px rgba(15, 23, 42, 0.02)",
              outline: "none"
            }}>
              <span style={{ fontSize:9, fontWeight:700, color: isSl ? C.indigo : C.muted, letterSpacing:.5 }}>{DAYS_S[day.getDay()]}</span>
              <span style={{ fontSize:13, fontWeight:800, color: C.text }}>{day.getDate()}</span>
              {isTd && <span style={{ width:4, height:4, borderRadius:"50%", background:C.indigo }}/>}
              {!isTd && sc.max > 0 && <span style={{ fontSize:9, fontWeight:800, color:g.c }}>{g.g}</span>}
              {!isTd && sc.max === 0 && <span style={{ fontSize:9, color:C.dim }}>–</span>}
            </button>
          );
        })}
      </div>

      {/* Selected day */}
      <div style={{ padding:"0 16px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
          <div>
            <div style={{ fontSize:17, fontWeight:700, color:C.text }}>{DAYS_F[selDate.getDay()]}</div>
            <div style={{ fontSize:11, color:C.muted, marginTop:2 }}>{TYPE_LABEL[getDayType(selDate)]} · Day {dayNum(selDay)}</div>
          </div>
          {selSc.max > 0 && (() => {
            const g = gradeOf(selSc.pct);
            return (
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:13, fontWeight:800, color:g.c }}>{g.g} — {g.l}</div>
                <div style={{ fontSize:11, color:C.muted, marginTop:1 }}>{selSc.got}/{selSc.max} pts</div>
              </div>
            );
          })()}
        </div>

        {/* Selected Day Timeline */}
        <div style={{ position: "relative", paddingLeft: 0, marginTop: 14 }}>
          {/* Timeline Path (Walking Trail) */}
          <div style={{
            position: "absolute",
            left: 71,
            top: 14,
            bottom: 14,
            width: 0,
            borderLeft: "3px dashed rgba(99, 102, 241, 0.12)",
          }}/>
          
          <div style={{ display:"flex", flexDirection:"column", gap:18 }}>
            {selBlks.map(b => (
              <Block key={b.id} b={b} st={selTrk[b.id] || ""}
                onToggle={() => b.track && onToggle(selDay, b.id)}
                onAssign={() => b.assign && onAssign(selDay, b.assign)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   JOURNEY VIEW
───────────────────────────────────────── */
function JourneyView({ dn, jStart, tracking, getBlocks, dayNum }) {
  const jPct  = Math.min(dn / JOURNEY_TOTAL, 1);
  const exStg = getEx(dn);
  const exIdx = EX_STAGES.findIndex(([d]) => dn <= d);

  // Weekly grades
  const weeks = [];
  if (jStart) {
    const start = parseLocalDate(jStart);
    for (let w = 0; w < Math.ceil(JOURNEY_TOTAL / 7); w++) {
      const ws = new Date(start);
      ws.setDate(start.getDate() + w * 7);
      if (ws > new Date()) break;
      let got = 0, max = 0;
      for (let i = 0; i < 7; i++) {
        const day = new Date(ws);
        day.setDate(ws.getDate() + i);
        if (day > new Date()) break;
        const dk = toKey(day);
        const sc = calcScore(getBlocks(dk), tracking[dk] || {});
        got += sc.got; max += sc.max;
      }
      if (max > 0) {
        const g = gradeOf(max ? got / max : 0);
        weeks.push({ w: w + 1, got, max, pct: max ? got / max : 0, g, ws: new Date(ws) });
      }
    }
  }

  // Prayer streak
  let pStreak = 0;
  if (jStart) {
    const start = parseLocalDate(jStart);
    start.setHours(0, 0, 0, 0);
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    
    const todayKey = toKey(new Date());
    let isFirstDay = true;
    
    while (cursor >= start) {
      const dk  = toKey(cursor);
      const trk = tracking[dk] || {};
      const prays = getBlocks(dk).filter(b => b.prayer && b.track && b.w > 0);
      const allDone = prays.length > 0 && prays.every(b => trk[b.id] === "done");
      
      if (isFirstDay && dk === todayKey) {
        if (allDone) {
          pStreak++;
        }
        isFirstDay = false;
      } else {
        if (!allDone) break;
        pStreak++;
      }
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  const Card = ({ children, style = {} }) => (
    <div style={{ 
      background:C.surface, 
      border:"none", 
      borderRadius:20, 
      padding:20, 
      boxShadow: "0 10px 30px rgba(15, 23, 42, 0.04)",
      ...style 
    }}>
      {children}
    </div>
  );

  const Label = ({ children }) => (
    <div style={{ fontSize:9, fontWeight:800, color:C.muted, letterSpacing:2, marginBottom:10 }}>{children}</div>
  );

  return (
    <div style={{ padding:"28px 16px 32px", display:"flex", flexDirection:"column", gap:16 }}>
      <div>
        <div style={{ fontSize:26, fontWeight:800, color:C.text }}>Journey</div>
        <div style={{ fontSize:13, color:C.muted, marginTop:2 }}>66-day habit formation system</div>
      </div>

      {/* Main progress */}
      <Card>
        <div style={{ display:"flex", justifyContent:"space-between", marginBottom:8 }}>
          <span style={{ fontSize:14, fontWeight:700, color:C.text }}>Day {dn} of {JOURNEY_TOTAL}</span>
          <span style={{ fontSize:14, fontWeight:800, color:C.indigo }}>{Math.round(jPct * 100)}%</span>
        </div>
        <div style={{ height:8, background:C.dim, borderRadius:99, overflow:"hidden", marginBottom:8 }}>
          <div style={{ height:"100%", borderRadius:99, background:`linear-gradient(90deg, #4f46e5, #818cf8)`, width:`${jPct * 100}%`, transition:"width .6s ease" }}/>
        </div>
        <div style={{ fontSize:11, color:C.muted }}>{JOURNEY_TOTAL - dn} days remaining to lock in your habits</div>
      </Card>

      {/* Exercise stage */}
      <Card>
        <Label>EXERCISE STAGE</Label>
        <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12 }}>
          <span style={{ fontSize:26 }}>🏃</span>
          <div>
            <div style={{ fontSize:14, fontWeight:700, color:C.text }}>{exStg[1]} · {exStg[2]}</div>
            <div style={{ fontSize:11, color:C.muted, marginTop:2 }}>
              {exIdx >= 0 && exIdx < EX_STAGES.length - 1
                ? `Level up on Day ${EX_STAGES[exIdx][0] + 1}`
                : "🔥 Final level. Keep going."}
            </div>
          </div>
        </div>
        <div style={{ display:"flex", gap:4 }}>
          {EX_STAGES.map(([md], i) => {
            const ss = i === 0 ? 1 : EX_STAGES[i - 1][0] + 1;
            return (
              <div key={i} style={{
                flex:1, height:4, borderRadius:99,
                background: dn >= md ? C.green : dn >= ss ? C.indigo : C.dim,
                transition:"background .3s",
              }}/>
            );
          })}
        </div>
      </Card>

      {/* Prayer streak */}
      <Card style={{ display:"flex", alignItems:"center", gap:12 }}>
        <div style={{ width:44, height:44, borderRadius:12, background:C.greenBg, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, flexShrink:0 }}>🕌</div>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:15, fontWeight:700, color:C.text }}>{pStreak} day{pStreak !== 1 ? "s" : ""} streak</div>
          <div style={{ fontSize:11, color:C.muted, marginTop:1 }}>All 5 prayers completed daily</div>
        </div>
        {pStreak > 0 && <span style={{ fontSize:24 }}>🔥</span>}
      </Card>

      {/* Weekly grades */}
      <Label style={{ marginTop:8 }}>WEEKLY GRADES</Label>
      {weeks.length === 0 ? (
        <Card style={{ textAlign:"center", padding:28 }}>
          <div style={{ fontSize:32, marginBottom:8 }}>📊</div>
          <div style={{ fontSize:13, color:C.muted }}>Complete your first tracked day to see grades</div>
        </Card>
      ) : (
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {[...weeks].reverse().map(({ w, got, max, pct, g, ws }) => (
            <div key={w} style={{ background:C.surface, border:"none", borderRadius:20, padding:"14px 16px", display:"flex", alignItems:"center", gap:12, boxShadow: "0 10px 30px rgba(15, 23, 42, 0.04)" }}>
              <div style={{ width:40, height:40, borderRadius:12, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, fontWeight:900, background:`${g.c}15`, color:g.c, flexShrink:0 }}>
                {g.g}
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:700, color:C.text }}>Week {w}</div>
                <div style={{ fontSize:11, color:C.muted, marginTop:1 }}>{ws.getDate()} {MONTHS[ws.getMonth()]} · {got}/{max} pts</div>
              </div>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:14, fontWeight:800, color:g.c }}>{Math.round(pct * 100)}%</div>
                <div style={{ fontSize:10, color:C.muted, marginTop:1 }}>{g.l}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────
   DAILY REFLECTIONS CARD
───────────────────────────────────────── */
function ReflectionCard({ dk, reflections, onChangeReflection }) {
  const refl = reflections[dk] || { positive: "", improve: "" };
  
  return (
    <div style={{
      background: C.surface,
      borderRadius: 20,
      padding: "20px 18px",
      marginTop: 24,
      boxShadow: "0 10px 30px rgba(15, 23, 42, 0.04)",
      display: "flex",
      flexDirection: "column",
      gap: 16
    }}>
      <div>
        <span style={{ fontSize: 9, fontWeight: 800, color: C.indigo, letterSpacing: 1.5 }}>FEEDBACK LOOP</span>
        <div style={{ fontSize: 18, fontWeight: 800, color: C.text, marginTop: 4 }}>Daily Reflection</div>
      </div>
      
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label style={{ fontSize: 11, fontWeight: 700, color: C.muted }}>What went well today?</label>
        <textarea
          value={refl.positive || ""}
          onChange={e => onChangeReflection(dk, "positive", e.target.value)}
          placeholder="E.g., completed deep work, focused wife time..."
          rows={2}
          style={{
            border: "none",
            borderRadius: 10,
            padding: "10px 12px",
            fontSize: 13,
            outline: "none",
            background: "rgba(15, 23, 42, 0.02)",
            color: C.text,
            fontFamily: "inherit",
            resize: "none",
            lineHeight: 1.4
          }}
        />
      </div>
      
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label style={{ fontSize: 11, fontWeight: 700, color: C.muted }}>One thing to improve tomorrow?</label>
        <textarea
          value={refl.improve || ""}
          onChange={e => onChangeReflection(dk, "improve", e.target.value)}
          placeholder="E.g., start wind down 10 mins earlier..."
          rows={2}
          style={{
            border: "none",
            borderRadius: 10,
            padding: "10px 12px",
            fontSize: 13,
            outline: "none",
            background: "rgba(15, 23, 42, 0.02)",
            color: C.text,
            fontFamily: "inherit",
            resize: "none",
            lineHeight: 1.4
          }}
        />
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   ASSIGN MODAL
───────────────────────────────────────── */
function AssignModal({ type, current, opts, custIn, setCustIn, onSel, onCust, onClose }) {
  const isDeep = type === "deep";
  const isEve = type === "evening";
  const isCommute = type.startsWith("commute");

  let title = "🧠 Deep Work Block";
  let sub = "6:00 – 8:30 AM · Your peak focus window";
  
  if (isEve) {
    title = "🌙 Evening Block";
    sub = "Post-Isha · Mechanical tasks only";
  } else if (isCommute) {
    title = "🚗 Commute Session";
    sub = "Optimize your travel time";
  }

  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, zIndex:50, display:"flex", alignItems:"flex-end", background:"rgba(15, 23, 42, 0.45)" }}>
      <div onClick={e => e.stopPropagation()} style={{
        background:C.surface, borderRadius:"24px 24px 0 0", width:"100%", maxWidth:430,
        margin:"0 auto", padding:"24px 20px 36px", borderTop:`1px solid ${C.border}`,
        boxShadow: "0 -8px 40px rgba(0, 0, 0, 0.08)"
      }}>
        <div style={{ width:36, height:4, background:C.dim, borderRadius:99, margin:"0 auto 20px" }}/>
        <div style={{ fontSize:16, fontWeight:800, color:C.text, marginBottom:2 }}>
          {title}
        </div>
        <div style={{ fontSize:12, color:C.muted, marginBottom:16 }}>
          {sub}
        </div>

        <div style={{ display:"flex", flexDirection:"column", gap:8, maxHeight:220, overflowY:"auto", marginBottom:16 }}>
          {opts.map(opt => (
            <button key={opt} onClick={() => onSel(opt)} style={{
              textAlign:"left", padding:"14px 16px", borderRadius:12, fontSize:13, fontWeight:600,
              cursor:"pointer", transition:"all .15s",
              background: current === opt ? C.indigoBg : "rgba(15, 23, 42, 0.02)",
              border: `1.5px solid ${current === opt ? C.indigo : "transparent"}`,
              color: current === opt ? C.indigo : C.text,
              outline: "none"
            }}>
              {current === opt ? "✓  " : ""}{opt}
            </button>
          ))}
        </div>

        <div style={{ display:"flex", gap:8, marginBottom:12 }}>
          <input
            value={custIn}
            onChange={e => setCustIn(e.target.value)}
            onKeyDown={e => e.key === "Enter" && custIn.trim() && onCust()}
            placeholder="Add custom option..."
            style={{
              flex:1, border:`1.5px solid ${C.border}`, borderRadius:12, padding:"12px 14px",
              fontSize:13, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text,
            }}
          />
          <button onClick={onCust} disabled={!custIn.trim()} style={{
            padding:"12px 18px", background:C.indigo, color:"#fff", borderRadius:12,
            fontSize:13, fontWeight:700, border:"none", cursor:"pointer", opacity: custIn.trim() ? 1 : .4,
            outline: "none"
          }}>Add</button>
        </div>

        <button onClick={onClose} style={{
          width:"100%", padding:12, background:"rgba(15, 23, 42, 0.02)", border:`1px solid ${C.border}`,
          borderRadius:12, fontSize:13, fontWeight:600, color:C.muted, cursor:"pointer",
          outline: "none"
        }}>Cancel</button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   SETTINGS VIEW
───────────────────────────────────────── */
function SettingsView({
  jStart,
  onChangeJStart,
  latitude,
  setLatitude,
  longitude,
  setLongitude,
  method,
  setMethod,
  onSaveLocation,
  tracking,
  assigns,
  custDeep,
  custEve,
  custCommute,
  reflections,
  onRestore
}) {
  const [inpLat, setInpLat] = useState(String(latitude));
  const [inpLng, setInpLng] = useState(String(longitude));
  const [inpMeth, setInpMeth] = useState(method);
  const [backupText, setBackupText] = useState("");

  useEffect(() => {
    setInpLat(String(latitude));
    setInpLng(String(longitude));
    setInpMeth(method);
  }, [latitude, longitude, method]);

  const handleExport = () => {
    const backupObj = {
      jstart: jStart,
      assigns: assigns,
      tracking: tracking,
      custDeep: custDeep,
      custEve: custEve,
      custCommute: custCommute,
      reflections: reflections,
      lat: latitude,
      lng: longitude,
      pmethod: method
    };
    const str = JSON.stringify(backupObj, null, 2);
    navigator.clipboard.writeText(str)
      .then(() => alert("Backup data copied to clipboard!"))
      .catch(() => alert("Failed to copy. Please copy the text below manually."));
  };

  const handleImport = () => {
    if (!backupText.trim()) {
      alert("Please paste the backup JSON first!");
      return;
    }
    const success = onRestore(backupText);
    if (success) setBackupText("");
  };

  return (
    <div style={{ padding:"28px 16px 32px", display:"flex", flexDirection:"column", gap:24 }}>
      <div>
        <div style={{ fontSize:24, fontWeight:800, color:C.text }}>Settings</div>
        <div style={{ fontSize:12, color:C.muted, marginTop:2 }}>Configure coordinates, dates, and data backups</div>
      </div>

      {/* Section 1: Journey Date */}
      <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
        <span style={{ fontSize: 9, fontWeight: 800, color: C.indigo, letterSpacing: 1.5 }}>JOURNEY START DATE</span>
        <input
          type="date"
          value={jStart || ""}
          onChange={e => e.target.value && onChangeJStart(e.target.value)}
          style={{
            border:"none", borderRadius:10, padding:"10px 12px",
            fontSize:13, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text, width:"100%"
          }}
        />
      </div>

      {/* Section 2: Prayer coordinates */}
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        <span style={{ fontSize: 9, fontWeight: 800, color: C.indigo, letterSpacing: 1.5 }}>LOCATION & PRAYERS</span>
        <div style={{ display:"flex", gap:10 }}>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:4 }}>
            <label style={{ fontSize:10, fontWeight:700, color:C.muted }}>Latitude</label>
            <input
              type="number"
              step="0.0001"
              value={inpLat}
              onChange={e => setInpLat(e.target.value)}
              style={{
                border:"none", borderRadius:10, padding:"10px 12px",
                fontSize:13, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text, width:"100%"
              }}
            />
          </div>
          <div style={{ flex:1, display:"flex", flexDirection:"column", gap:4 }}>
            <label style={{ fontSize:10, fontWeight:700, color:C.muted }}>Longitude</label>
            <input
              type="number"
              step="0.0001"
              value={inpLng}
              onChange={e => setInpLng(e.target.value)}
              style={{
                border:"none", borderRadius:10, padding:"10px 12px",
                fontSize:13, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text, width:"100%"
              }}
            />
          </div>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
          <label style={{ fontSize:10, fontWeight:700, color:C.muted }}>Calculation Method</label>
          <select
            value={inpMeth}
            onChange={e => setInpMeth(parseInt(e.target.value, 10))}
            style={{
              border:"none", borderRadius:10, padding:"10px 12px",
              fontSize:13, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text, width:"100%",
              cursor:"pointer"
            }}
          >
            <option value={1}>Hanafi - Karachi (Univ. of Islamic Sciences)</option>
            <option value={2}>ISNA (Society of North America)</option>
            <option value={3}>Muslim World League</option>
            <option value={4}>Umm Al-Qura (Makkah)</option>
            <option value={5}>Egyptian Authority</option>
            <option value={7}>Tehran University</option>
            <option value={8}>Gulf Region</option>
            <option value={9}>Kuwait</option>
            <option value={10}>Qatar</option>
            <option value={11}>MUIS (Singapore)</option>
            <option value={12}>UOIF (France)</option>
            <option value={13}>Diyanet (Turkey)</option>
            <option value={14}>Spiritual Admin (Russia)</option>
            <option value={15}>Moonsighting Committee</option>
          </select>
        </div>
        <button
          onClick={() => onSaveLocation(parseFloat(inpLat), parseFloat(inpLng), inpMeth)}
          style={{
            padding:"12px 18px", background:C.indigo, color:"#fff",
            border:"none", borderRadius:12, fontSize:12, fontWeight:700, cursor:"pointer",
            marginTop: 4, outline: "none"
          }}
        >
          Save Location
        </button>
      </div>

      {/* Section 3: Backup */}
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        <span style={{ fontSize: 9, fontWeight: 800, color: C.indigo, letterSpacing: 1.5 }}>BACKUP & RESTORE</span>
        <button
          onClick={handleExport}
          style={{
            padding:"12px 18px", background:"transparent", color:C.text,
            border:`1.5px solid ${C.border}`, borderRadius:12, fontSize:12, fontWeight:700, cursor:"pointer",
            outline: "none"
          }}
        >
          📤 Export Progress (Copy JSON)
        </button>
        <div style={{ display:"flex", flexDirection:"column", gap:4, marginTop: 4 }}>
          <label style={{ fontSize:10, fontWeight:700, color:C.muted }}>Import Progress</label>
          <textarea
            placeholder="Paste JSON backup string here..."
            value={backupText}
            onChange={e => setBackupText(e.target.value)}
            rows={2}
            style={{
              border:"none", borderRadius:10, padding:"10px 12.5px",
              fontSize:11, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text, width:"100%",
              fontFamily:"monospace", resize:"vertical"
            }}
          />
        </div>
        <button
          onClick={handleImport}
          style={{
            padding:"12px 18px", background:C.greenBg, color:C.green,
            border:`1px solid ${C.green}44`, borderRadius:12, fontSize:12, fontWeight:700, cursor:"pointer",
            outline: "none"
          }}
        >
          📥 Restore Backup
        </button>
      </div>

      {/* Section 4: Exercise Stage Reference */}
      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        <span style={{ fontSize: 9, fontWeight: 800, color: C.indigo, letterSpacing: 1.5 }}>EXERCISE PROGRESSION</span>
        <div style={{ display:"flex", flexDirection:"column", gap:12, background:C.surface, padding:16, borderRadius:18, boxShadow: "0 10px 30px rgba(15, 23, 42, 0.04)" }}>
          {EX_STAGES.map(([d, dur, type, desc], i) => {
            const isLast = i === EX_STAGES.length - 1;
            return (
              <div key={d} style={{
                borderBottom: isLast ? "none" : `1px solid rgba(15, 23, 42, 0.04)`,
                paddingBottom: isLast ? 0 : 8,
                marginBottom: isLast ? 0 : 4
              }}>
                <div style={{ display:"flex", justifyContent:"space-between", marginBottom:3 }}>
                  <span style={{ fontSize:12, fontWeight:700, color:C.text }}>{type}</span>
                  <span style={{ fontSize:9.5, fontWeight:600, color:C.muted }}>Days 1-{d} · {dur}</span>
                </div>
                <div style={{ fontSize:11, color:C.muted }}>{desc}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────
   START PROMPT MODAL
───────────────────────────────────────── */
function StartPromptModal({ onSelect }) {
  const [customDate, setCustomDate] = useState(toKey(new Date()));

  const handleSelectToday = () => {
    onSelect(toKey(new Date()));
  };

  const handleSelectYesterday = () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    onSelect(toKey(yesterday));
  };

  const handleSelectCustom = () => {
    if (customDate) {
      onSelect(customDate);
    }
  };

  return (
    <div style={{ 
      minHeight:"100vh", background:"#fffcf6", display:"flex", alignItems:"center", 
      justifyContent:"center", padding:16 
    }}>
      <div style={{
        background:C.surface, border:`1px solid ${C.border}`, borderRadius:24,
        padding:28, width:"100%", maxWidth:380, textAlign:"center", boxShadow:"0 10px 30px rgba(15, 23, 42, 0.05)"
      }}>
        <div style={{ fontSize:48, marginBottom:12 }}>🚀</div>
        <div style={{ fontSize:20, fontWeight:800, color:C.text, marginBottom:8 }}>
          Begin Your 66-Day Journey
        </div>
        <p style={{ fontSize:13, color:C.muted, lineHeight:1.5, marginBottom:24 }}>
          Establish habits that stick. Select the starting date of your 66-day journey:
        </p>

        <div style={{ display:"flex", flexDirection:"column", gap:10, marginBottom:20 }}>
          <button onClick={handleSelectToday} style={{
            padding:12, background:C.indigo, color:"#fff", border:"none",
            borderRadius:12, fontSize:13, fontWeight:700, cursor:"pointer",
            boxShadow:"0 4px 12px rgba(79, 70, 229, 0.15)", outline: "none"
          }}>
            Start Today ({toKey(new Date())})
          </button>
          
          <button onClick={handleSelectYesterday} style={{
            padding:12, background:"rgba(15, 23, 42, 0.02)", color:C.text, border:`1.5px solid ${C.border}`,
            borderRadius:12, fontSize:13, fontWeight:700, cursor:"pointer", outline: "none"
          }}>
            Start Yesterday
          </button>
        </div>

        <div style={{ height:`1px`, background:C.border, margin:`20px 0` }} />

        <div style={{ display:"flex", flexDirection:"column", gap:8, alignItems:"stretch" }}>
          <label style={{ fontSize:11, fontWeight:700, color:C.muted, textAlign:"left" }}>
            Or pick a custom start date:
          </label>
          <div style={{ display:"flex", gap:8 }}>
            <input
              type="date"
              value={customDate}
              onChange={e => setCustomDate(e.target.value)}
              style={{
                flex:1, border:`1.5px solid ${C.border}`, borderRadius:12, padding:"8px 10px",
                fontSize:13, outline:"none", background:"rgba(15, 23, 42, 0.02)", color:C.text
              }}
            />
            <button onClick={handleSelectCustom} style={{
              padding:"8px 16px", background:C.greenBg, color:C.green,
              border:`1px solid ${C.green}44`, borderRadius:12, fontSize:13, fontWeight:700, cursor:"pointer",
              outline: "none"
            }}>
              Confirm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
