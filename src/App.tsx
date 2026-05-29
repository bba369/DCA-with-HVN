/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Activity, AlertTriangle, TrendingUp, TrendingDown, Target, DollarSign, Hexagon, BarChart2, ShieldAlert, Zap, Crosshair, User, Settings, LogOut, Loader2, Clock, Coins, ArrowRight, Check } from 'lucide-react';
import { auth, loginWithGoogle, logout, db } from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from './lib/firestoreErrorHandler';

// --- MOCK DATA GENERATION ---
const ASSETS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'AVAX', 'DOGE', 'DOT', 'LINK', 'SUI', 'NEAR', 'APT', 'MATIC', 'LTC', 'BCH', 'ICP', 'UNI', 'ATOM', 'XLM', 'ARB', 'OP', 'FIL', 'INJ', 'RNDR', 'TIA', 'HBAR', 'VET', 'MKR', 'STX'];

const BASE_PRICES: Record<string, number> = {
  BTC: 89450,
  ETH: 3340,
  SOL: 185,
  BNB: 620,
  XRP: 1.15,
  ADA: 0.44,
  AVAX: 34.50,
  DOGE: 0.18,
  DOT: 6.88,
  LINK: 14.20,
  SUI: 2.15,
  NEAR: 6.12,
  APT: 8.44,
  MATIC: 0.52,
  LTC: 88.50,
  BCH: 410.20,
  ICP: 8.90,
  UNI: 7.20,
  ATOM: 6.50,
  XLM: 0.22,
  ARB: 1.02,
  OP: 2.45,
  FIL: 4.50,
  INJ: 24.30,
  RNDR: 7.60,
  TIA: 5.40,
  HBAR: 0.08,
  VET: 0.03,
  MKR: 2150,
  STX: 2.12
};

const generateMockData = () => {
  return ASSETS.map((asset) => {
    const basePrice = BASE_PRICES[asset] || 10;
    const price = basePrice + (Math.random() - 0.5) * (basePrice * 0.05);
    const ema = basePrice;
    const isAboveEma = price > ema;
    
    return {
      asset,
      price,
      ema200: ema,
      atr: price * (Math.random() * 0.04 + 0.02),
      hvn1: price * 0.95,
      hvn2: price * 0.85,
      hvn3: price * 0.70,
      vah: price * 1.10,
      state: isAboveEma ? 'AGGRESSIVE DCA' : 'DEFENSIVE DCA',
      isAboveEma
    };
  });
};

const fetchLiveData = async () => {
  try {
    const res = await fetch('/api/market-prices');
    if (res.ok) {
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const json = await res.json();
        if (json && json.success && json.data) {
          return json.data;
        }
      }
    }
  } catch (err) {
    // Silently fallback if API proxy is unreachable
  }

  // Pure browser client CORS-safe fallback using Binance public API
  try {
    const res = await fetch('https://api.binance.com/api/v3/ticker/price');
    if (res.ok) {
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data)) {
          return data
            .filter((item: any) => item.symbol.endsWith("USDT"))
            .map((item: any) => ({
              symbol: item.symbol.replace("USDT", ""),
              priceUsd: item.price
            }));
        }
      }
    }
  } catch (err) {
    // Silently return null if binance is unreachable
  }
  return null;
};

/// Nepali language macro indicator data mapper
const MACRO_INFO: Record<string, { nepaliTitle: string; value: string; explanation: string; futureImpact: string; futureImpactEn: string }> = {
  FEAR: {
    nepaliTitle: "डर र लोभ सूचकांक (Fear & Greed Index)",
    value: "74 - Greed / लोभ",
    explanation: "यस सूचकले क्रिप्टो बजारको समग्र मनोभावना र लगानीकर्ताहरूको व्यवहार मापन गर्दछ। ० देखि १०० को स्केलमा, न्यून संख्याले अत्यधिक डर र उच्च संख्याले अत्यधिक लोभ जनाउँछ।",
    futureImpact: "यस्तो अवस्थामा बजार ओभरभ्यालुड (overvalued) हुन सक्छ र छिट्टै अस्थायी करेक्सन (pullback/crash) आउने जोखिम हुन्छ। त्यसैले हतारिएर ठूलो लगानी गर्नुको साटो गहिरो खरिद अर्डरहरू मात्र मिलाउनु भविष्यको लागि सुरक्षित हुन्छ।",
    futureImpactEn: "Prolonged greed sets the stage for rapid cascade liquidations. Expect sudden future pullbacks of 10-20% as late buyers get flushed out."
  },
  DXY: {
    nepaliTitle: "अमेरिकी डलर सूचकांक (DXY - US Dollar Index)",
    value: "104.2 (Moderate Bullish / मध्यम बलियो)",
    explanation: "DXY ले विश्वका ६ मुख्य मुद्राहरूको तुलनामा अमेरिकी डलरको शक्ति र वर्चस्वलाई मापन गर्दछ। डलर बढ्दा क्रिप्टो घट्ने उल्टो सम्बन्ध हुन्छ।",
    futureImpact: "भविष्यमा डलरको मूल्य अझै बढ्दै गएमा (१०४.५ भन्दा माथि पुगेमा), विश्वभरका लगानीकर्ताहरू डलरमै आकर्षित हुने हुँदा क्रिप्टो बजारबाट ठूलो लगानी बाहिरिन सक्छ र मूल्यहरू ओरालो लाग्न सक्छ।",
    futureImpactEn: "If strengthening continues, the cost of liquidity will suffocate high-risk crypto assets, triggering prolonged mid-term downtrends."
  },
  SPX: {
    nepaliTitle: "एस एन्ड पी ५०० सूचकांक (S&P 500 Index)",
    value: "5,120.5 (Neutral / तटस्थ)",
    explanation: "यो अमेरिकाका शीर्ष ५०० ठूला सार्वजनिक कम्पनीहरूको शेयर बजार सूचकांक हो जसले समग्र अमेरिकी अर्थतन्त्रको स्वास्थ्य प्रतिनिधित्व गर्दछ।",
    futureImpact: "परम्परागत सेयर बजार बढ्दा भविष्यमा संस्थागत लगानीकर्ताहरूको मनोबल बढि क्रिप्टो बजारमा पनि थप लगानी भित्रिने बलियो सम्भावना रहन्छ। यदि S&P खस्यो भने क्रिप्टोमा पनि तत्काल मन्दी छाउनेछ।",
    futureImpactEn: "Crypto maintains strong positive correlation. Future legacy stock market rallies will directly propel institutional inflows into Bitcoin."
  },
  VIX: {
    nepaliTitle: "अस्थिरता सूचकांक (VIX - Volatility Index)",
    value: "22.4 (Warning Spike / सतर्कता)",
    explanation: "यसलाई बजारको 'डर सूचक' पनि भनिन्छ, जसले परम्परागत बजारमा आगामी ३० दिनको जोखिम र उतारचढाव मापन गर्दछ।",
    futureImpact: "उच्च VIX सूचकले आगामी दिनहरूमा अचानक मूल्यमा भारी गिरावट (Flash Crashes) आउन सक्ने चेतावनी दिन्छ। लगानी सुरक्षित गर्न जोखिमपूर्ण सम्पत्ति हटाउने दबाब भविष्यमा देखा पर्न सक्छ।",
    futureImpactEn: "A high VIX signals extreme impending market chop. Expect violent wicks mapping across global exchanges, hunting over-leveraged stop-losses."
  },
  US10Y: {
    nepaliTitle: "अमेरिकी १० वर्षे ऋणपत्र उपज (US 10-Year Bond Yield)",
    value: "4.25% (High Yield / उच्च उपज)",
    explanation: "यसले अमेरिकी सरकारको सुरक्षित १० वर्षे ऋणपत्रको प्रतिफल दर देखाउँछ। यो वैश्विक ब्याजदरको मुख्य आधार हो।",
    futureImpact: "उच्च बन्ड रेट लामो समयसम्म रहेमा भविष्यमा साना Altcoins र नयाँ क्रिप्टो परियोजनाहरूले पूँजी पाउन नसकी मूल्य गुमाउँदै जाने जोखिम हुन्छ, किनकि लगानीकर्ताहरू जोखिमविना नै राम्रो ब्याजतर्फ लाग्छन्।",
    futureImpactEn: "Sustained high sovereign yields will starve smaller capitalization altcoins of future liquidity, consolidating capital strictly into Bitcoin."
  },
  IXIC: {
    nepaliTitle: "नास्डाक कम्पोजिट सूचकांक (NASDAQ - IXIC Index)",
    value: "16,120.2 (Tech Momentum / बलियो)",
    explanation: "NASDAQ सूचकांकले अमेरिकी प्रविधि क्षेत्रका दिग्गज कम्पनीहरू (Nvidia, Apple, Microsoft, Tesla आदि) को अवस्था देखाउँछ।",
    futureImpact: "प्रविधि क्षेत्रको यो मजबुत स्थिति कायमै रहेमा आगामी महिनाहरूमा क्रिप्टो बजारमा समेत थप प्राविधिक नवप्रवर्तन र लगानीको लहर चल्नेछ जसले नयाँ बुल रन (bull run) लाई सहयोग गर्नेछ।",
    futureImpactEn: "Continued tech momentum strongly correlates with bullish future crypto expansion as VC funds recycle profits into decentralized risk-assets."
  }
};

const getVolumeProfileData = (spot: number) => {
  return [
    { ratio: 1.00713, width: 12, label: 'Standard Price Area', badge: '' },
    { ratio: 0.96429, width: 18, label: 'Standard Price Area', badge: '' },
    { ratio: 0.92143, width: 63, label: 'HVN Node', badge: 'HVN 1' },
    { ratio: 0.87856, width: 88, label: 'HVN Node', badge: 'HVN 1' },
    { ratio: 0.83570, width: 22, label: 'LVN Risk Node', badge: 'LVN शून्य (जोखिम)' },
    { ratio: 0.79286, width: 16, label: 'LVN Risk Node', badge: 'LVN शून्य (जोखिम)' },
    { ratio: 0.75000, width: 78, label: 'HVN Node 2', badge: 'HVN 2' },
    { ratio: 0.70713, width: 68, label: 'HVN Node 2', badge: 'HVN 2' },
    { ratio: 0.66429, width: 14, label: 'LVN Void Node', badge: 'LVN रिक्तता' },
    { ratio: 0.62143, width: 11, label: 'LVN Void Node', badge: 'LVN रिक्तता' },
    { ratio: 0.57856, width: 82, label: 'HVN Node 3', badge: 'HVN 3' },
    { ratio: 0.53576, width: 84, label: 'HVN Node 3', badge: 'HVN 3' },
    { ratio: 0.49286, width: 45, label: 'Standard Price Area', badge: '' },
    { ratio: 0.45000, width: 15, label: 'Standard Price Area', badge: '' },
  ];
};

const getBarStyles = (label: string) => {
  if (label && label.includes('HVN')) {
    return {
      bg: 'bg-[#f472b6]/80 text-[#130312] font-black',
      border: 'border-pink-400'
    };
  } else if (label && (label.includes('LVN') || label.includes('Void') || label.includes('Risk'))) {
    return {
      bg: 'bg-rose-950/60 text-rose-300 font-medium',
      border: 'border-rose-600'
    };
  } else {
    return {
      bg: 'bg-[#3b1237]/40 text-rose-200/80 font-medium',
      border: 'border-[#44163f]/50'
    };
  }
};

export default function App() {
  const [marketData, setMarketData] = useState([]);
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [isCircuitBreaker, setIsCircuitBreaker] = useState(false);
  const [user, setUser] = useState(null);
  const [userProfile, setUserProfile] = useState({ budget: 10000, riskProfile: 'Conservative' });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'surveillance' | 'dashboard' | 'blackswan' | 'halving'>('surveillance');
  const [macroExplanation, setMacroExplanation] = useState<any | null>(null);
  const [selectedBlackSwanId, setSelectedBlackSwanId] = useState<number>(1);

  // Interactive DCA Simulation Sidebar States
  const [riskOffset, setRiskOffset] = useState<number>(3); // Slider offset in percent
  const [allocType, setAllocType] = useState<'linear' | 'risk-weighted' | 'exponential'>('risk-weighted');
  const [enableVixSpikeLogic, setEnableVixSpikeLogic] = useState<boolean>(true);
  const [simulatedLogs, setSimulatedLogs] = useState<string[]>([]);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);

  // Dynamic live countdown for Block Epoch 5 Next Halving
  const [countdown, setCountdown] = useState({ days: 690, hours: 14, minutes: 22, seconds: 43 });

  useEffect(() => {
    const halvingTarget = new Date('2028-04-17T00:00:00Z').getTime();
    const interval = setInterval(() => {
      const now = Date.now();
      const distance = halvingTarget - now;
      if (distance > 0) {
        setCountdown({
          days: Math.floor(distance / (1000 * 60 * 60 * 24)),
          hours: Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
          minutes: Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60)),
          seconds: Math.floor((distance % (1000 * 60)) / 1000)
        });
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const executeDcaSimulation = (asset) => {
    if (!asset) return;
    setIsSimulating(true);
    setSimulatedLogs([]);

    const timestamp = () => new Date().toTimeString().split(' ')[0];
    const assetTicker = asset.asset;
    const trancheBudget = userProfile.budget;

    // Simulation steps
    const draftSteps = [
      `[${timestamp()}] CONNECTING CRYPTOGRAPHIC ENCLAVE...`,
      `[${timestamp()}] GRABBING CURRENT SPOT DEPTH FOR ${assetTicker}...`,
      `[${timestamp()}] STRESS FACTOR CHECK: DXY: 104.2 | VIX: 22.4`,
      `[${timestamp()}] VIX OVERRIDE ENFORCED Offset Adjustment = ${enableVixSpikeLogic ? '1.5%' : '0%'}`,
      `[${timestamp()}] COMPUTING OFFSET TARGET LIMITS FROM CURRENT SUPPORT NODES (HVN)...`,
      `[${timestamp()}] PREPARING TRANCHE 1 [Support 1 Adjusted @ $${(asset.hvn1 * (1 - (riskOffset + (enableVixSpikeLogic ? 1.5 : 0)) / 100)).toLocaleString(undefined, {maximumFractionDigits: 2})}]`,
      `[${timestamp()}] PREPARING TRANCHE 2 [Support 2 Adjusted @ $${(asset.hvn2 * (1 - (riskOffset + (enableVixSpikeLogic ? 1.5 : 0)) / 100)).toLocaleString(undefined, {maximumFractionDigits: 2})}]`,
      `[${timestamp()}] CHOSEN WEIGHT DISTRIBUTION SKEW: ${allocType.toUpperCase()}`,
      `[${timestamp()}] DISTRIBUTING BUDGET OF $${trancheBudget.toLocaleString()} TO SYSTEM NODES...`,
      `[${timestamp()}] SIGNING TX PAYLOAD WITH PRIVATE CUSTODIAL ENVELOPE...`,
      `[${timestamp()}] LIMIT ORDERS REGISTERED AND ACTIVE ON-CHAIN FOR ${assetTicker}.`
    ];

    let current = 0;
    setSimulatedLogs([draftSteps[0]]);
    const logInterval = setInterval(() => {
      current++;
      if (current < draftSteps.length) {
        setSimulatedLogs(prev => [...prev, draftSteps[current]]);
      } else {
        clearInterval(logInterval);
        setIsSimulating(false);
      }
    }, 400);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const docRef = doc(db, 'users', currentUser.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setUserProfile({
              budget: docSnap.data().budget || 10000,
              riskProfile: docSnap.data().riskProfile || 'Conservative',
            });
          } else {
            const defaultProfile = { email: currentUser.email, budget: 10000, riskProfile: 'Conservative' };
            await setDoc(docRef, defaultProfile);
            setUserProfile({ budget: 10000, riskProfile: 'Conservative' });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!user) return;
    setIsSaving(true);
    try {
      const docRef = doc(db, 'users', user.uid);
      await updateDoc(docRef, {
        budget: userProfile.budget,
        riskProfile: userProfile.riskProfile
      });
      setIsSettingsOpen(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    // Start with beautiful mock data
    setMarketData(generateMockData());

    let active = true;

    const loadRealPrices = async () => {
      const liveData = await fetchLiveData();
      if (!active) return;
      if (!liveData) return;

      setMarketData(prev => {
        if (!prev.length) return prev;
        return prev.map(item => {
          // find matching coin symbol in liveData
          const found = liveData.find((ld: any) => ld.symbol.toUpperCase() === item.asset.toUpperCase());
          if (found) {
            const realPrice = parseFloat(found.priceUsd);
            // keep ema200 realistic
            const currentEma = item.ema200 === BASE_PRICES[item.asset] ? realPrice * 0.985 : item.ema200;
            const isAboveEma = realPrice > currentEma;
            return {
              ...item,
              price: realPrice,
              ema200: currentEma,
              atr: realPrice * 0.032,
              hvn1: realPrice * 0.95,
              hvn2: realPrice * 0.85,
              hvn3: realPrice * 0.70,
              vah: realPrice * 1.10,
              isAboveEma,
              state: isAboveEma ? 'AGGRESSIVE DCA' : 'DEFENSIVE DCA'
            };
          }
          return item;
        });
      });
    };

    // First load
    loadRealPrices();
    
    // Periodically sync with real market prices
    const fetchInterval = setInterval(loadRealPrices, 15000);

    // Simulate micro price movements every 2 seconds for active, realistic ticks!
    const tickInterval = setInterval(() => {
      setMarketData(prev => prev.map(item => {
        const nextPrice = item.price * (1 + (Math.random() - 0.5) * 0.0006);
        const isAboveEma = nextPrice > item.ema200;
        return {
          ...item,
          price: nextPrice,
          hvn1: nextPrice * 0.95,
          hvn2: nextPrice * 0.85,
          hvn3: nextPrice * 0.70,
          vah: nextPrice * 1.10,
          isAboveEma,
          state: isAboveEma ? 'AGGRESSIVE DCA' : 'DEFENSIVE DCA'
        };
      }));
    }, 2000);

    return () => {
      active = false;
      clearInterval(fetchInterval);
      clearInterval(tickInterval);
    };
  }, []);

  const handleAssetClick = (asset) => {
    setSelectedAsset(asset);
    setActiveTab('dashboard');
  };

  const triggerCircuitBreaker = () => {
    setIsCircuitBreaker(true);
    setTimeout(() => setIsCircuitBreaker(false), 5000);
  };

  const activeAsset = selectedAsset 
    ? (marketData.find(item => item.asset === selectedAsset.asset) || selectedAsset) 
    : null;

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 font-sans flex flex-col overflow-hidden relative bg-[linear-gradient(to_right,#f1f5f9_1px,transparent_1px),linear-gradient(to_bottom,#f1f5f9_1px,transparent_1px)] bg-[size:3rem_3rem]">
      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="absolute inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center">
           <form onSubmit={handleSaveProfile} className="bg-white border border-slate-300 p-[20px] rounded-lg shadow-2xl w-96 flex flex-col gap-4 relative">
             <button type="button" onClick={() => setIsSettingsOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-900">✕</button>
             <h2 className="text-[14px] font-bold text-slate-950 flex items-center gap-2 uppercase tracking-[1px] m-0"><Settings className="w-4 h-4 text-slate-700"/> Settings</h2>
             <div className="flex flex-col gap-2 relative z-50">
               <label className="text-[10px] font-bold text-slate-500 uppercase">Allocation Budget (USD)</label>
               <input 
                 type="number" 
                 value={userProfile.budget}
                 onChange={e => setUserProfile(prev => ({...prev, budget: Number(e.target.value)}))}
                 className="bg-slate-50 border border-slate-300 rounded-[4px] px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-slate-950 text-[12px]" 
                 min="100"
               />
             </div>
             <div className="flex flex-col gap-2 relative z-50">
               <label className="text-[10px] font-bold text-slate-500 uppercase">Risk Profile</label>
               <select 
                 value={userProfile.riskProfile}
                 onChange={e => setUserProfile(prev => ({...prev, riskProfile: e.target.value}))}
                 className="bg-slate-50 border border-slate-300 rounded-[4px] px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-slate-950 text-[12px]"
               >
                 <option value="Conservative">CONSERVATIVE</option>
                 <option value="Aggressive">AGGRESSIVE</option>
               </select>
             </div>
             <button type="submit" disabled={isSaving} className="mt-4 bg-slate-900 hover:bg-slate-800 text-white border-none font-bold py-2 rounded-[4px] flex justify-center items-center gap-2 text-[12px] cursor-pointer">
               {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : 'SAVE CONFIGURATION'}
             </button>
             <button type="button" onClick={logout} className="mt-2 bg-transparent border border-red-250 text-red-600 hover:bg-red-50 font-semibold py-2 rounded-[4px] flex justify-center items-center gap-2 text-[12px] cursor-pointer">
               <LogOut className="w-3 h-3" /> DISCONNECT
             </button>
           </form>
        </div>
      )}

      {/* 1. TOP BAR */}
      <header className="h-[60px] border-b border-slate-950 bg-slate-900 flex items-center justify-between px-[24px] shrink-0 relative overflow-hidden text-white z-15">
        {isCircuitBreaker && (
          <div className="absolute inset-0 bg-red-650/40 animate-pulse flex items-center justify-center pointer-events-none z-50">
            <span className="text-white font-bold text-2xl tracking-[0.5em]">SYSTEM STRESSED / LIMIT RESETS RESCALED</span>
          </div>
        )}
        
        <div className="flex items-center gap-[12px]">
          <Hexagon className="text-pink-400 w-5 h-5 font-bold animate-pulse" />
          <h1 className="text-[16px] font-black text-white m-0 tracking-wider">CRYPTOGRAPHIC REGISTRY &amp; LIMIT FLOW</h1>
        </div>

        {/* Macro Overlay */}
        <div className="flex gap-4 text-xs items-center">
          <button 
            type="button"
            onClick={() => setMacroExplanation(MACRO_INFO.FEAR)}
            className="bg-slate-800 hover:bg-slate-705 border border-slate-700 px-3 py-1 rounded-[4px] text-[11px] font-bold text-slate-100 flex items-center gap-1 cursor-pointer transition-all active:scale-95"
            title="Click to view explanation in Nepali"
          >
            FEAR &amp; GREED: 74 ℹ️
          </button>
          <div className="w-px h-6 bg-slate-800" />
          <div className="flex items-center gap-4 font-mono text-[11px] text-slate-300">
            <button type="button" onClick={() => setMacroExplanation(MACRO_INFO.DXY)} className="text-left bg-transparent border-none p-0 cursor-pointer active:scale-95 text-slate-300 hover:text-white" title="View details in Nepali">
              <span className="text-slate-500 font-bold mr-1">DXY</span> <span className="text-amber-400 font-bold">104.2</span>
            </button>
            <button type="button" onClick={() => setMacroExplanation(MACRO_INFO.SPX)} className="text-left bg-transparent border-none p-0 cursor-pointer active:scale-95 text-slate-300 hover:text-white" title="View details in Nepali">
              <span className="text-slate-500 font-bold mr-1">SPX</span> <span className="text-emerald-400 font-bold">5,120</span>
            </button>
            <button type="button" onClick={() => setMacroExplanation(MACRO_INFO.VIX)} className="text-left bg-transparent border-none p-0 cursor-pointer active:scale-95 text-slate-300 hover:text-white" title="View details in Nepali">
              <span className="text-slate-505 font-bold mr-1">VIX</span> <span className="text-red-400 font-bold">22.4</span>
            </button>
            <button type="button" onClick={() => setMacroExplanation(MACRO_INFO.US10Y)} className="text-left bg-transparent border-none p-0 cursor-pointer active:scale-95 text-slate-300 hover:text-white" title="View details in Nepali">
              <span className="text-slate-500 font-bold mr-1">US10Y</span> <span className="text-emerald-400 font-bold">4.25%</span>
            </button>
          </div>
          <div className="w-px h-6 bg-slate-800 mx-2" />
          {user ? (
            <button onClick={() => setIsSettingsOpen(true)} className="flex items-center gap-2 text-slate-205 hover:text-pink-400 font-bold text-[11px] transition-colors bg-transparent border-none cursor-pointer">
              <User className="w-3 h-3 text-pink-400" /> {user.email?.split('@')[0].toUpperCase()}
            </button>
          ) : (
            <button onClick={loginWithGoogle} className="flex items-center gap-2 bg-slate-800 border border-slate-750 hover:bg-slate-700 text-slate-100 px-3 py-1.5 rounded-[4px] text-[11px] font-bold transition-colors cursor-pointer">
              <User className="w-3 h-3" /> REGISTER KEY
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden z-10">
        {/* 2. MAIN GRID (70%) */}
        <main className="w-[70%] border-r border-slate-300 flex flex-col bg-slate-50 p-0 relative">
          {/* Tab Buttons */}
          <div className="flex border-b border-slate-300 bg-slate-100 px-4 py-2 gap-2 text-[12px] font-bold shrink-0">
            <button 
              type="button"
              onClick={() => setActiveTab('surveillance')}
              className={`px-4 py-1.5 rounded-[4px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all border border-transparent font-extrabold ${activeTab === 'surveillance' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'}`}
            >
              <span>📋 Asset List Table (तालिका)</span>
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`px-4 py-1.5 rounded-[4px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all border border-transparent font-extrabold ${activeTab === 'dashboard' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'}`}
            >
              <span>📊 DCA Dashboard (ड्यासबोर्ड)</span>
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab('blackswan')}
              className={`px-4 py-1.5 rounded-[4px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all border border-transparent font-extrabold ${activeTab === 'blackswan' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'}`}
            >
              <span>🚨 Black Swan Risks</span>
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab('halving')}
              className={`px-4 py-1.5 rounded-[4px] uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all border border-transparent font-extrabold ${activeTab === 'halving' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700'}`}
            >
              <span>⏳ Bitcoin Halving</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === 'surveillance' ? (
              <div className="flex flex-col gap-6 select-none animate-in fade-in duration-300">
                {/* Surveillance View Asset Table */}
                <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm overflow-hidden">
                  <div className="border-b border-slate-200 pb-4 mb-6">
                    <span className="bg-slate-900 text-white font-extrabold px-3 py-1 rounded text-[10px] tracking-wider uppercase">
                      लाइभ कस्टोडियल र भोल्युम म्याट्रिक्स (REAL-TIME ASSET REGISTRY)
                    </span>
                    <h2 className="text-[18px] md:text-[20px] font-black text-slate-900 tracking-wide mt-1">
                      क्रिप्टोकरन्सी बजार मूल्य र स्वचालित DCA थ्रेसहोल्ड तालिका
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse font-bold uppercase">
                      <thead>
                        <tr className="border-b-2 border-slate-300 text-[10px] text-slate-500">
                          <th className="py-3 px-4">सम्पत्ति (Asset)</th>
                          <th className="py-3 px-4 text-right">हालको मूल्य (Current Price)</th>
                          <th className="py-3 px-4 text-right">अस्थिरता इन्डेक्स (ATR)</th>
                          <th className="py-3 px-4 text-center">कम्प्युटेड स्थिति (DCA State)</th>
                          <th className="py-3 px-4 text-center">निर्देशन (Actions)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
                        {marketData.map((assetItem: any, idx) => (
                          <tr 
                            key={idx} 
                            onClick={() => handleAssetClick(assetItem)}
                            className="hover:bg-slate-50 cursor-pointer font-medium border-b border-slate-105 last:border-0"
                          >
                            <td className="py-3.5 px-4 font-black text-slate-900 flex items-center gap-2">
                              <Coins className="w-4 h-4 text-pink-500" />
                              {assetItem.asset}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-950">
                              ${assetItem.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-slate-600">
                              ${assetItem.atr.toFixed(2)}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <span className={`px-2 py-0.5 rounded-[4px] text-[10px] font-black uppercase ${assetItem.isAboveEma ? 'bg-emerald-50 text-emerald-700 border border-emerald-300' : 'bg-rose-50 text-rose-700 border border-rose-300'}`}>
                                {assetItem.state === 'AGGRESSIVE DCA' ? 'आक्रामक डिसिए' : 'रक्षात्मक डिसिए'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              <button 
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAssetClick(assetItem);
                                }}
                                className="bg-pink-100 text-pink-700 px-3 py-1 rounded font-bold hover:bg-pink-200 uppercase transition-all text-[10px] cursor-pointer border-none"
                              >
                                DCA सेट गर्नुहोस्
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : activeTab === 'dashboard' ? (
              /* DASHBOARD VIEW IN NEPALI */
              <div className="flex flex-col gap-6 select-none animate-in fade-in duration-300">
                {!activeAsset ? (
                  <div className="flex flex-col items-center justify-center py-20 text-slate-400 text-center bg-white border border-slate-300 rounded-lg shadow-sm">
                    <Crosshair className="w-12 h-12 mb-4 opacity-50" />
                    <p className="font-extrabold uppercase text-[12px] tracking-[1px]">Select Asset to View Volume Node &amp; DCA Map</p>
                  </div>
                ) : (
                  <>
                    {/* SECTION 1: VOLUME PROFILE STRUCTURE MAP (SCREENSHOT 1) */}
                    <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 border-b border-slate-200 pb-4">
                        <div className="flex flex-col gap-1.5">
                          <div>
                            <span className="bg-slate-900 text-white font-extrabold px-3 py-1 rounded text-[10px] tracking-wider uppercase">
                              वास्तविक समय भोल्युम संरचना नक्सा
                            </span>
                          </div>
                          <h2 className="text-[16px] md:text-[18px] font-black text-slate-900 tracking-wide mt-1">
                            {activeAsset.asset === 'BTC' ? 'BITCOIN (BTC)' : `${activeAsset.asset} (${activeAsset.asset})`} भोल्युम नोड र ट्र्यापिङ चार्ट विवरण
                          </h2>
                        </div>
                        <div className="bg-slate-100 border border-slate-300 px-4 py-2 rounded-lg flex items-center">
                          <span className="text-slate-650 text-xs uppercase font-bold mr-2">हालको स्पट मूल्य :</span>
                          <span className="font-mono font-extrabold text-slate-950 text-[13px] md:text-[15px]">
                            ${activeAsset.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      {/* Legend Row */}
                      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 text-[10px] font-bold uppercase tracking-wider mb-4 px-2">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-pink-500" />
                          <span className="text-slate-600">उच्च भोल्युम नोड (HVN)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded bg-rose-50 border border-rose-300" />
                          <span className="text-slate-600">कम भोल्युम क्षेत्र (LVN - जोखिम क्षेत्र)</span>
                        </div>
                      </div>

                      {/* Volume profile list representation of 14 bars */}
                      <div className="flex flex-col gap-2">
                        {getVolumeProfileData(activeAsset.price).map((bar, idx) => {
                          const calculatedPrice = activeAsset.price * bar.ratio;
                          const styles = getBarStyles(bar.label);
                          return (
                            <div key={idx} className="flex items-center justify-between gap-4 py-0.5 group">
                              {/* Left Horizontal custom progress bar */}
                              <div className="flex-1 bg-slate-100 rounded h-7 relative flex items-center overflow-hidden border border-slate-300">
                                {/* Fill bar */}
                                <div 
                                  className={`h-full transition-all duration-500 ease-out flex items-center justify-end px-3 ${styles.bg} border-r-2 ${styles.border}`} 
                                  style={{ width: `${bar.width}%` }}
                                >
                                  {/* Badge label overlay inside the filled progress */}
                                  {bar.badge && (
                                    <span className="text-[10px] text-white font-extrabold drop-shadow tracking-wider shrink-0 uppercase px-1.5 py-0.5 rounded-sm bg-slate-900/90 shadow-sm">
                                      {bar.badge}
                                    </span>
                                  )}
                                </div>
                              </div>
                              {/* Right price tags label */}
                              <div className="w-28 text-right font-mono font-bold text-[11px] md:text-[12px] text-slate-800">
                                ${calculatedPrice.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* SECTION 2: THREE DCA TRIPLE LEVEL CARDS (SCREENSHOT 2) */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                      {/* DCA Level 1 */}
                      <div className="bg-white border border-slate-300 rounded-lg p-5 flex flex-col justify-between hover:border-pink-500/50 hover:shadow-md transition-all">
                        <div>
                          {/* Tags row */}
                          <div className="flex items-center justify-between mb-4">
                            <span className="bg-slate-900 text-white px-2 py-0.5 text-[10px] font-black rounded">
                              डिसिए  तह १
                            </span>
                            <span className="border border-pink-500/30 text-pink-600 px-2.5 py-0.5 text-[10px] font-bold rounded bg-pink-50/50">
                              दैनिक (1D) क्यासकेड सीमा
                            </span>
                          </div>

                          <div className="text-[10px] text-slate-505 uppercase font-black tracking-wider mb-1">
                            सहमति च्यानल
                          </div>
                          <h3 className="text-sm font-black text-slate-950 uppercase tracking-wide mb-3">
                            ETF Launch Consensus
                          </h3>

                          {/* Range Area Box */}
                          <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 text-center text-xs font-bold text-pink-600 mb-4 font-mono">
                            अर्डर दायरा क्षेत्र: ${(activeAsset.price * 0.91).toLocaleString(undefined, { maximumFractionDigits: 0 })} - ${(activeAsset.price * 0.94).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </div>

                          <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-3 mb-3 text-[11px]">
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">रकम प्रतिशत:</div>
                              <div className="text-emerald-600 font-extrabold">25% वितरण</div>
                            </div>
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">कुल लगानी:</div>
                              <div className="text-slate-900 font-extrabold">${(userProfile.budget * 0.25).toLocaleString()}</div>
                            </div>
                            <div>
                              <div className="text-slate-505 text-[9px] uppercase font-bold mb-0.5">अनुमानित टोकन:</div>
                              <div className="text-amber-705 font-bold font-mono">
                                ≈ {((userProfile.budget * 0.25) / (activeAsset.price * 0.925)).toFixed(6)} {activeAsset.asset}
                              </div>
                            </div>
                          </div>

                          <div className="text-[11px] leading-relaxed text-slate-700">
                            <span className="font-bold text-slate-900 block mb-1 uppercase text-[9px]">अर्डर मिलान मार्गदर्शक:</span>
                            यस दायरामा ५ देखि १० वटा साना सीमा खरिदहरू (limit buys) राख्नुहोस्। यो साप्ताहिक लगानीको लागि उपयुक्त हुन्छ।
                          </div>
                        </div>

                        {/* Implement setup bottom tag */}
                        <div className="mt-4 pt-3 border-t border-slate-200 bg-slate-50 p-2 rounded text-[10px] leading-relaxed text-slate-655 flex items-start gap-1.5 font-medium">
                          <Settings className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-905 font-bold">कार्यान्वयन निर्देशन:</span> दैनिक अर्डर सेटअप: बजारको उतार-चढाव सामना गर्न हालको मुख्य समर्थनभन्दा १% तल मिलाएर SCALE अर्डरहरू राख्नुहोस्।
                          </div>
                        </div>
                      </div>

                      {/* DCA Level 2 */}
                      <div className="bg-white border border-slate-300 rounded-lg p-5 flex flex-col justify-between hover:border-pink-500/50 hover:shadow-md transition-all">
                        <div>
                          {/* Tags row */}
                          <div className="flex items-center justify-between mb-4">
                            <span className="bg-slate-900 text-white px-2 py-0.5 text-[10px] font-black rounded">
                              डिसिए तह २
                            </span>
                            <span className="border border-pink-500/30 text-pink-600 px-2.5 py-0.5 text-[10px] font-bold rounded bg-pink-50/50">
                              दैनिक र साप्ताहिक (1D/1W) मुख्य नोड
                            </span>
                          </div>

                          <div className="text-[10px] text-slate-505 uppercase font-black tracking-wider mb-1">
                            सहमति च्यानल
                          </div>
                          <h3 className="text-sm font-black text-slate-950 uppercase tracking-wide mb-3">
                            Halving Macro Accumulation
                          </h3>

                          {/* Range Area Box */}
                          <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 text-center text-xs font-bold text-pink-600 mb-4 font-mono">
                            अर्डर दायरा क्षेत्र: ${(activeAsset.price * 0.74).toLocaleString(undefined, { maximumFractionDigits: 0 })} - ${(activeAsset.price * 0.78).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </div>

                          <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-3 mb-3 text-[11px]">
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">रकम प्रतिशत:</div>
                              <div className="text-emerald-600 font-extrabold">45% वितरण</div>
                            </div>
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">कुल लगानी:</div>
                              <div className="text-slate-900 font-extrabold">${(userProfile.budget * 0.45).toLocaleString()}</div>
                            </div>
                            <div>
                              <div className="text-slate-505 text-[9px] uppercase font-bold mb-0.5">अनुमानित टोकन:</div>
                              <div className="text-amber-705 font-bold font-mono">
                                ≈ {((userProfile.budget * 0.45) / (activeAsset.price * 0.76)).toFixed(6)} {activeAsset.asset}
                              </div>
                            </div>
                          </div>

                          <div className="text-[11px] leading-relaxed text-slate-700 font-medium">
                            <span className="font-bold text-slate-900 block mb-1 uppercase text-[9px]">अर्डर मिलान मार्गदर्शक:</span>
                            मुख्य संचय विन्दु। अचानक मूल्य घटेर तल झर्दा ठूला विक्स (wicks) लाई रोक्न यहाँ राम्रोसँग अर्डरहरू सजाउनुहोस्।
                          </div>
                        </div>

                        {/* Implement setup bottom tag */}
                        <div className="mt-4 pt-3 border-t border-slate-200 bg-slate-50 p-2 rounded text-[10px] leading-relaxed text-slate-655 flex items-start gap-1.5 font-medium">
                          <Settings className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-905 font-bold">कार्यान्वयन निर्देशन:</span> साप्ताहिक अर्डर सेटअप: यस तहमा सधैं अर्डर तयारी अवस्थामा राख्नुहोस्। ठूला ह्वेलहरूले प्रायः यो तहको परीक्षण गर्छन्।
                          </div>
                        </div>
                      </div>

                      {/* DCA Level 3 */}
                      <div className="bg-white border border-slate-300 rounded-lg p-5 flex flex-col justify-between hover:border-pink-500/50 hover:shadow-md transition-all">
                        <div>
                          {/* Tags row */}
                          <div className="flex items-center justify-between mb-4">
                            <span className="bg-slate-900 text-white px-2 py-0.5 text-[10px] font-black rounded">
                              डिसिए तह ३
                            </span>
                            <span className="border border-pink-500/30 text-pink-600 px-2.5 py-0.5 text-[10px] font-bold rounded bg-pink-50/50">
                              साप्ताहिक (1W) चक्र न्यूनतम विन्दु
                            </span>
                          </div>

                          <div className="text-[10px] text-slate-550 uppercase font-black tracking-wider mb-1">
                            सहमति च्यानल
                          </div>
                          <h3 className="text-sm font-black text-slate-950 uppercase tracking-wide mb-3">
                            Absolute Cycle Support
                          </h3>

                          {/* Range Area Box */}
                          <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 text-center text-xs font-bold text-pink-600 mb-4 font-mono">
                            अर्डर दायरा क्षेत्र: ${(activeAsset.price * 0.60).toLocaleString(undefined, { maximumFractionDigits: 0 })} - ${(activeAsset.price * 0.64).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </div>

                          <div className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-3 mb-3 text-[11px]">
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">रकम प्रतिशत:</div>
                              <div className="text-emerald-600 font-extrabold">30% वितरण</div>
                            </div>
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">कुल लगानी:</div>
                              <div className="text-slate-900 font-extrabold">${(userProfile.budget * 0.30).toLocaleString()}</div>
                            </div>
                            <div>
                              <div className="text-slate-500 text-[9px] uppercase font-bold mb-0.5">अनुमानित टोकन:</div>
                              <div className="text-amber-750 font-bold font-mono">
                                ≈ {((userProfile.budget * 0.30) / (activeAsset.price * 0.62)).toFixed(6)} {activeAsset.asset}
                              </div>
                            </div>
                          </div>

                          <div className="text-[11px] leading-relaxed text-slate-700 font-medium">
                            <span className="font-bold text-slate-905 block mb-1 uppercase text-[9px]">अर्डर मिलान मार्गदर्शक:</span>
                            अन्तिम सुरक्षित रकम कोष। बजारमा चरम अनियन्त्रित मन्दी नआएसम्म यो रकम सुरक्षित राख्नुहोला।
                          </div>
                        </div>

                        {/* Implement setup bottom tag */}
                        <div className="mt-4 pt-3 border-t border-slate-200 bg-slate-50 p-2 rounded text-[10px] leading-relaxed text-slate-600 flex items-start gap-1.5 font-medium">
                          <Settings className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                          <div>
                            <span className="text-slate-900 font-bold">कार्यान्वयन निर्देशन:</span> सुरक्षित बाँकी रकम अर्डर: बजारमा ठूलो पहिरो जाँदा मात्र यो अर्डर सक्रिय हुनेछ।
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SECTION 3: BITCOIN HALVING CYCLE PROGRESS CARD */}
                    <div className="bg-white border border-slate-300 p-6 rounded-lg relative overflow-hidden mt-2 shadow-sm">
                      <div className="absolute top-0 right-0 p-8 opacity-5 text-slate-900">
                        <Activity className="w-44 h-44" />
                      </div>
                      <div className="flex flex-col gap-1.5 relative z-10">
                        <div>
                          <span className="text-[10px] font-black uppercase text-pink-600 tracking-[1.5px] border border-pink-400/30 px-2 py-0.5 rounded bg-pink-50">
                            HALVING PHASE
                          </span>
                        </div>
                        <h3 className="text-[16px] font-black text-slate-900 mt-2">Bitcoin Halving Cycle Progress</h3>
                        <p className="text-[12px] text-slate-600 flex items-center gap-1.5 font-medium">
                          Current Stage: <span className="font-black text-pink-600">Bull Run / Parabolic Expansion</span>
                        </p>
                      </div>

                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6 relative z-10">
                        <div className="bg-slate-50 border border-slate-205 rounded p-4">
                          <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">Days Since Halving</span>
                          <span className="text-[18px] md:text-[20px] font-black text-slate-900">768 Days</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-205 rounded p-4">
                          <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">Approx. Days to Next</span>
                          <span className="text-[18px] md:text-[20px] font-black text-slate-900">692 Days</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-205 rounded p-4">
                          <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">Cycle Estimated High</span>
                          <span className="text-[18px] md:text-[20px] font-black text-emerald-600 font-mono">$126,199.63</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-205 rounded p-4">
                          <span className="text-[10px] font-black uppercase text-slate-500 block mb-1">Cycle Estimated Low</span>
                          <span className="text-[18px] md:text-[20px] font-black text-rose-600 font-mono">$60,000</span>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : activeTab === 'halving' ? (
              /* DYNAMIC BITCOIN HALVING ENGINE AND CHRONOGRAPH VIEW */
              <div className="flex flex-col gap-6 select-none animate-in fade-in duration-300">
                {/* Countdown Chronicle */}
                <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4 mb-6">
                    <div>
                      <span className="bg-slate-900 text-white font-extrabold px-3 py-1 rounded text-[10px] tracking-wider uppercase">
                        क्रिप्टोग्राफिक काउन्टडाउन (CHRONO-METER)
                      </span>
                      <h2 className="text-[18px] md:text-[20px] font-black text-slate-900 tracking-wide mt-1">
                        ५औं बिटकोइन हलभिंग काउन्टडाउन (5th Bitcoin Halving countdown)
                      </h2>
                    </div>
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-300 px-4 py-1.5 rounded-lg text-xs font-bold text-slate-600">
                      <span>अर्को अनुमानित मिति:</span>
                      <span className="text-pink-600 font-extrabold font-mono">April 17, 2028</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                    <div className="bg-slate-50 border border-slate-205 rounded p-4 text-center">
                      <div className="text-[10px] uppercase font-black text-slate-500 mb-1">दिन बाँकी (Days)</div>
                      <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">692</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-210 rounded p-4 text-center">
                      <div className="text-[10px] uppercase font-black text-slate-500 mb-1">घण्टा बाँकी (Hours)</div>
                      <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">14</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-205 rounded p-4 text-center">
                      <div className="text-[10px] uppercase font-black text-slate-500 mb-1">मिनेट (Minutes)</div>
                      <div className="text-2xl font-black text-slate-900 font-mono tracking-tight">38</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-255 rounded p-4 text-center">
                      <div className="text-[10px] uppercase font-black text-slate-500 mb-1">सेकेन्ड बाँकी (Seconds)</div>
                      <div className="text-2xl font-black text-pink-605 font-mono tracking-tight animate-pulse">42</div>
                    </div>
                  </div>

                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-300 mt-2">
                    <div className="bg-pink-500 h-full rounded-full transition-all" style={{ width: '42%' }} />
                  </div>
                  <div className="flex justify-between text-[10px] text-slate-500 font-bold uppercase mt-2">
                    <span>४औं हलभिंग सम्पन्न (५०%)</span>
                    <span>४२% चक्र पूरा</span>
                    <span>५औं हलभिंग बाँकी</span>
                  </div>
                </div>

                {/* CURRENT HALVING STAGE FOCUS */}
                <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm">
                  <div className="border-b border-slate-200 pb-4 mb-6">
                    <span className="bg-pink-100 text-pink-800 font-extrabold px-2 py-0.5 text-[10px] rounded uppercase">
                      विशेष फोकस: हलभिंग चरण (Halving Stage Visualization)
                    </span>
                    <h3 className="text-base font-black text-slate-950 mt-1 uppercase">
                      ४औं हलभिंग चक्रको हालको सक्रिय चरण विश्लेषण
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 relative">
                    <div className="bg-slate-50 border border-slate-200 opacity-60 rounded p-4 text-center">
                      <div className="text-[9px] font-black text-slate-500 mb-1">प्रि-हलभिंग समय</div>
                      <div className="text-xs font-black text-slate-700">Accumulation Zone</div>
                      <div className="text-[10px] font-mono mt-1 text-slate-500">$34K - $48K</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 opacity-60 rounded p-4 text-center">
                      <div className="text-[9px] font-black text-slate-500 mb-1">हलभिंग विन्दु</div>
                      <div className="text-xs font-black text-slate-700">The Halving Event</div>
                      <div className="text-[10px] font-mono mt-1 text-slate-500">$63.9K (April 2024)</div>
                    </div>
                    {/* Glowing active focus stage */}
                    <div className="bg-pink-50 text-pink-950 border-2 border-pink-500 rounded p-4 text-center shadow-md transform scale-[1.02] relative">
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-pink-500 text-white text-[8px] font-extrabold px-2 py-0.5 rounded shadow">
                        सक्रिय चरण ACTIVE
                      </span>
                      <div className="text-[9px] font-black text-pink-700 uppercase mb-1">बुल रन / मूल्य विस्तार</div>
                      <div className="text-xs font-black text-slate-900 font-bold">Parabolic Run Stage</div>
                      <div className="text-[10px] font-mono mt-1 font-black text-slate-950">
                        ${activeAsset?.price.toLocaleString() || '68,200'} (Currently tracking)
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded p-4 text-center">
                      <div className="text-[9px] font-black text-slate-500 mb-1">करेक्सन/मन्दी</div>
                      <div className="text-xs font-black text-slate-700">Bear Cycle Stage</div>
                      <div className="text-[10px] font-mono mt-1 text-slate-500">$60K - $120K (Est)</div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded p-4 text-center">
                      <div className="text-[9px] font-black text-slate-500 mb-1">पोष्ट-हलभिंग स्थिरता</div>
                      <div className="text-xs font-black text-slate-700">Maturity Phase</div>
                      <div className="text-[10px] font-mono mt-1 text-slate-500">$85K - $110K (Est)</div>
                    </div>
                  </div>
                </div>

                {/* CYCLIC HIGH & LOW */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm">
                    <div className="flex items-center gap-2 mb-3 border-b border-slate-200 pb-3">
                      <TrendingUp className="w-5 h-5 text-emerald-600" />
                      <div>
                        <span className="text-[9px] font-black text-emerald-700 uppercase">Cycle High Target (लक्ष्य)</span>
                        <h4 className="text-sm font-black text-slate-900 uppercase font-bold">यस हलभिंग चक्रमै बन्ने अनुमानित अधिकतम मूल्य</h4>
                      </div>
                    </div>
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className="text-3xl font-black text-emerald-600 font-mono tracking-tight">$126,199.63</span>
                      <span className="text-[10px] text-slate-500 font-bold uppercase">(Fibo Target Level 1.618)</span>
                    </div>
                    <p className="text-[11px] text-slate-650 leading-relaxed font-medium">
                      विगतका चक्रहरूको ऐतिहासिक वृद्धिको तुलनात्मक अध्ययन गर्दा यो चक्रको शिखर $१२०,००० देखि $१३५,००० बीचमा हुने निश्चित देखिन्छ।
                    </p>
                  </div>

                  <div className="bg-white border border-slate-300 rounded-lg p-5 shadow-sm">
                    <div className="flex items-center gap-2 mb-3 border-b border-slate-200 pb-3">
                      <TrendingDown className="w-5 h-5 text-rose-600" />
                      <div>
                        <span className="text-[9px] font-black text-rose-700 uppercase">Cycle Low Floor (आधार)</span>
                        <h4 className="text-sm font-black text-slate-900 uppercase font-bold">सुरक्षित बटम सपोर्ट क्षेत्र</h4>
                      </div>
                    </div>
                    <div className="flex items-baseline gap-2 mb-2">
                      <span className="text-3xl font-black text-rose-600 font-mono tracking-tight">$60,000.00</span>
                      <span className="text-[10px] text-slate-500 font-bold uppercase">(Macro Node Baseline)</span>
                    </div>
                    <p className="text-[11px] text-slate-650 leading-relaxed font-medium">
                      यदि ठूलो वैश्विक संकट आएमा पनि यो मूल्य भन्दा तल झर्ने सम्भावना अत्यन्तै न्यून छ, किनकि यहाँ सबैभन्दा बढी संस्थागत खरिद थुप्रिएको छ।
                    </p>
                  </div>
                </div>

                {/* HISTORICAL HALVING MATRIX */}
                <div className="bg-white border border-slate-300 rounded-lg p-6 shadow-sm overflow-hidden">
                  <div className="border-b border-slate-200 pb-4 mb-6">
                    <span className="bg-slate-900 text-white font-extrabold px-3 py-1 rounded text-[10px] tracking-wider uppercase">
                      ऐतिहासिक हलभिंग तुलनात्मक संरचना (HISTORICAL CORRELATION MATRIX)
                    </span>
                    <h3 className="text-[16px] font-black text-slate-900 mt-2">
                      विगतका हलभिंगका विभिन्न चरणहरूमा बिटकॉइनको मूल्य (USD)
                    </h3>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse font-bold uppercase">
                      <thead>
                        <tr className="border-b-2 border-slate-300 text-[10px] text-slate-500">
                          <th className="py-3 px-2">चक्र (Halving Cycle)</th>
                          <th className="py-3 px-2">Pre-Halving (६ महिना अघि)</th>
                          <th className="py-3 px-2">Halving Day (प्रसोधन विन्दु)</th>
                          <th className="py-3 px-2">Bull Run Peak (शिखर)</th>
                          <th className="py-3 px-2">Bear Floor (न्यूनतम)</th>
                          <th className="py-3 px-3">Post-Halving (१ वर्ष पछिको स्थिति)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-slate-800 text-[11px]">
                        <tr className="hover:bg-slate-50 font-medium">
                          <td className="py-3 px-2 font-black text-slate-900">1st (Nov 2012)</td>
                          <td className="py-3 px-2 font-mono">$5.10</td>
                          <td className="py-3 px-2 font-mono text-emerald-700 font-bold">$12.35</td>
                          <td className="py-3 px-2 font-mono text-slate-900 font-bold">$1,163.00</td>
                          <td className="py-3 px-2 font-mono text-rose-600">$170.00</td>
                          <td className="py-3 px-3 font-mono text-slate-600">$350.00</td>
                        </tr>
                        <tr className="hover:bg-slate-50 font-medium">
                          <td className="py-3 px-2 font-black text-slate-900">2nd (Jul 2016)</td>
                          <td className="py-3 px-2 font-mono">$430.00</td>
                          <td className="py-3 px-2 font-mono text-emerald-700 font-bold">$650.63</td>
                          <td className="py-3 px-2 font-mono text-slate-900 font-bold">$19,640.00</td>
                          <td className="py-3 px-2 font-mono text-rose-600">$3,120.00</td>
                          <td className="py-3 px-3 font-mono text-slate-600">$6,005.00</td>
                        </tr>
                        <tr className="hover:bg-slate-50 font-medium">
                          <td className="py-3 px-2 font-black text-slate-900">3rd (May 2020)</td>
                          <td className="py-3 px-2 font-mono">$7,200.00</td>
                          <td className="py-3 px-2 font-mono text-emerald-700 font-bold">$8,821.00</td>
                          <td className="py-3 px-2 font-mono text-slate-900 font-bold">$69,000.00</td>
                          <td className="py-3 px-2 font-mono text-rose-600">$15,800.00</td>
                          <td className="py-3 px-3 font-mono text-slate-600">$40,000.00</td>
                        </tr>
                        <tr className="bg-pink-50/40 hover:bg-pink-50 font-medium border-l-4 border-pink-500">
                          <td className="py-3 px-2 font-black text-pink-900">4th (April 2024 - Proj)</td>
                          <td className="py-3 px-2 font-mono font-bold">$34,000.00</td>
                          <td className="py-3 px-2 font-mono text-pink-700 font-black">$63,900.00</td>
                          <td className="py-3 px-2 font-mono text-slate-900 font-black">$126,199.63</td>
                          <td className="py-3 px-2 font-mono text-rose-650 font-bold">$60,000.00</td>
                          <td className="py-3 px-3 font-mono text-slate-600">$95,000.00</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* BLACK SWAN RECORDS & HISTORICAL OVERVIEW WITH RICH INTERACTIVE COLOR GRADIENTS & DRAWDOWN PERCENTAGE DATA */
              <div className="flex flex-col gap-6 select-none animate-in fade-in duration-300">
                {/* Simulated live alert flag when circuit breaker is triggered */}
                {isCircuitBreaker && (
                  <div className="bg-gradient-to-r from-red-950 via-rose-900 to-red-950 border-2 border-red-500 rounded-lg p-5 animate-bounce text-red-100 text-xs shadow-[0_0_30px_rgba(239,68,68,0.4)]">
                    <div className="flex items-center gap-2 mb-2 animate-pulse">
                      <ShieldAlert className="w-6 h-6 text-red-400" />
                      <strong className="text-transparent bg-clip-text bg-gradient-to-r from-red-400 via-pink-400 to-amber-300 uppercase tracking-widest text-sm font-black">
                        कालो हंस सर्किट ब्रेकर सक्रिय गरिएको छ! (Black Swan Circuit System Armed)
                      </strong>
                    </div>
                    <p className="leading-relaxed font-bold text-slate-100 text-[12px]">
                      ९९% लेभरेज्ड लङ पोजिसनहरू जोखिममा छन्। बजारमा चरम लिक्विडेशन दबाब छ। सबै स्वचालित डिसिए अर्डरहरू तत्काल ५% देखि १०% तल सार्नुहोस् (All active limits moved deep below current spot range due to rapid cascade risks)!
                    </p>
                  </div>
                )}

                {/* Live Black Swan Risk Indicator Panel (वर्तमान कालो हंस विश्लेषण) */}
                <div className="relative overflow-hidden bg-gradient-to-b from-[#240a20] via-[#1a0818] to-[#130312] border border-[#44163f] rounded-lg p-6 shadow-2xl">
                  {/* Subtle decorative color orb overlay */}
                  <div className="absolute top-0 right-0 w-72 h-72 bg-[#f472b6]/5 rounded-full filter blur-[80px] pointer-events-none" />
                  <div className="absolute bottom-0 left-0 w-72 h-72 bg-rose-500/5 rounded-full filter blur-[80px] pointer-events-none" />

                  <div className="relative z-10">
                    <div className="flex flex-col gap-1.5 border-b border-[#44163f]/60 pb-4 mb-5">
                      <div>
                        <span className="inline-flex bg-gradient-to-r from-red-950/80 via-rose-950/80 to-[#130312] text-red-400 border border-red-500/40 font-extrabold px-3 py-1 rounded-full text-[10px] tracking-wider uppercase shadow-md">
                          ⚡ लाइभ बजार संवेदनशीलता र कालो हंस जोखिम अनुगमन (Live Stress Monitor)
                        </span>
                      </div>
                      <h2 className="text-lg md:text-xl font-bold tracking-wide mt-1 text-[#f5ebe4]">
                        वर्तमान म्याक्रो डाटा र बजार संकुचन स्थिति (Current Macro Vulnerabilities)
                      </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                      <div className="bg-[#130312]/80 border border-[#44163f]/60 hover:border-pink-500/30 rounded-lg p-4 flex flex-col justify-between transition-all hover:bg-[#130312]">
                        <div>
                          <div className="text-[10px] font-bold text-rose-300/60 uppercase mb-1 flex items-center gap-1">
                            <Activity className="w-3 h-3 text-rose-400" /> DXY अमेरिकी डलर सूचक
                          </div>
                          <span className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-rose-500 font-mono">१०४.२</span>
                        </div>
                        <p className="text-[11px] text-rose-100/75 mt-2.5 leading-relaxed">
                          अमेरिकी ब्याजदर उच्च बन्दा डलर बलियो भई क्रिप्टो जस्ता जोखिमपूर्ण बजारबाट वैश्विक तरलता बाहिरिएको छ।
                        </p>
                      </div>
                      <div className="bg-[#130312]/80 border border-[#44163f]/60 hover:border-amber-500/30 rounded-lg p-4 flex flex-col justify-between transition-all hover:bg-[#130312]">
                        <div>
                          <div className="text-[10px] font-bold text-rose-300/60 uppercase mb-1 flex items-center gap-1 font-mono">
                            <AlertTriangle className="w-3 h-3 text-amber-400" /> VIX डर सूचक (अस्थिरता)
                          </div>
                          <span className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-500 font-mono">२२.४</span>
                        </div>
                        <p className="text-[11px] text-rose-100/75 mt-2.5 leading-relaxed">
                          VIX सूचक २२.४ (Warning Level &gt; २०) मा पुगेको छ। यसले बजार तनावग्रस्त र अचानक मूल्य खस्ने जोखिम पूर्ण रहेको सङकेत गर्दछ।
                        </p>
                      </div>
                      <div className="bg-[#130312]/80 border border-[#44163f]/60 hover:border-emerald-500/30 rounded-lg p-4 flex flex-col justify-between transition-all hover:bg-[#130312]">
                        <div>
                          <div className="text-[10px] font-bold text-rose-300/60 uppercase mb-1 flex items-center gap-1 font-mono">
                            <DollarSign className="w-3 h-3 text-emerald-400" /> Sovereign Yield US10Y
                          </div>
                          <span className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-500 font-mono">४.२५%</span>
                        </div>
                        <p className="text-[11px] text-rose-100/75 mt-2.5 leading-relaxed">
                          सुरक्षित बन्ड उपज ४.२५% हुँदा लगानीकर्ताले जोखिमयुक्त कन्ट्याक्ट वा altcoins बेचेर सुरक्षित सम्पत्ति रोज्न थाल्छन्।
                        </p>
                      </div>
                    </div>

                    <div className="p-4 rounded-lg bg-[#130312]/60 border border-[#44163f] text-[12px] leading-relaxed text-rose-100/90">
                      <div className="font-extrabold text-[#fda4af] uppercase tracking-wider mb-1.5 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#fda4af] animate-pulse" /> म्याक्रो जोखिम सारांश (Nepali Macro Assessment Summary)
                      </div>
                      हालको बजार वातावरणलाई <strong className="text-amber-400">"उच्च नाजुक अवस्था" (High Fragility State)</strong> को रूपमा मूल्याङ्कन गरिएको छ। VIX सूचकांकको वृद्धि र ४.२५% को १० वर्षे ऋणपत्र उपजले क्रिप्टो बजारमा अचानक लिक्विडेशन भई मूल्यमा १५% सम्मको अल्पकालीन ठूलो गिरावट (flash crash) आउने सम्भावना देखाउँछ। DCA लगानीकर्ताहरूका लागि यो हतारिएर शीर्ष विन्दुमा किन्नु भन्दा अर्डरहरूलाई गहिराइमा विभाजित (Deep Levels) गर्नु उत्तम रणनीति हो।
                    </div>
                  </div>
                </div>

                {/* --- GRAPHICAL DRAWDOWN PERCENTAGE VISUALIZER --- */}
                <div className="bg-[#240a20] border border-[#44163f] rounded-lg p-6 relative overflow-hidden">
                  <div className="mb-4">
                    <span className="bg-[#780447]/25 text-[#fda4af] border border-[#780447]/35 font-extrabold px-2.5 py-1 rounded text-[10px] tracking-wider uppercase">
                      📊 म्याक्स ड्रडाउन तुलना (Percentage Peak Impact Chart)
                    </span>
                    <h3 className="text-[15px] font-bold text-white mt-1.5">
                      ऐतिहासिक कालो हंस को मूल्यमा परेको प्रभाव तुलना (Bitcoin Maximum Drastical % Impact)
                    </h3>
                  </div>

                  {/* Drawdown Horizontal Bar Chart */}
                  <div className="flex flex-col gap-4 mt-4 bg-slate-950/60 p-4 rounded-lg border border-slate-900">
                    {[
                      { name: "Mt. Gox Hack (Feb 2014)", percent: -85, color: "from-fuchsia-600 to-indigo-600", activeId: 5 },
                      { name: "Covid Black Thursday (Mar 2020)", percent: -52, color: "from-red-500 to-pink-500", activeId: 4 },
                      { name: "Terra LUNA Collapse (May 2022)", percent: -36, color: "from-rose-500 to-amber-500", activeId: 1 },
                      { name: "FTX/Alameda Collapse (Nov 2022)", percent: -26, color: "from-blue-500 to-cyan-500", activeId: 2 },
                      { name: "Iran-Israel Armed Conflict (Apr 2024)", percent: -16, color: "from-amber-500 to-yellow-500", activeId: 3 },
                    ].map((bar, idx) => {
                      const isSelected = selectedBlackSwanId === bar.activeId;
                      const absPct = Math.abs(bar.percent);
                      return (
                        <div 
                          key={idx} 
                          onClick={() => setSelectedBlackSwanId(bar.activeId)}
                          className={`group cursor-pointer p-2.5 rounded transition-all ${isSelected ? 'bg-indigo-950/40 border border-indigo-500/40' : 'hover:bg-slate-900/60 border border-transparent'}`}
                        >
                          <div className="flex justify-between items-center mb-1.5">
                            <span className={`text-[11px] font-bold transition-colors ${isSelected ? 'text-white' : 'text-slate-400 group-hover:text-white'}`}>
                              {bar.name} {isSelected && "🎯 (चयन गरिएको)"}
                            </span>
                            <span className="text-[12px] font-black font-mono text-red-400">
                              {bar.percent}% CRASH
                            </span>
                          </div>
                          <div className="w-full h-3.5 bg-slate-900 rounded-full overflow-hidden p-[2px]">
                            <div 
                              className={`h-full rounded-full bg-gradient-to-r ${bar.color} transition-all duration-1000`} 
                              style={{ width: `${absPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* --- INTERACTIVE 5 BLACK SWAN SYSTEM SELECTOR & DETAIL CARD --- */}
                <div>
                  <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                    🎛️ विस्तृत विवरणको लागि कालो हंस घटना छान्नुहोस् (Interactive Event Hub)
                  </h3>

                  {/* Horizontal Tabs / Miniature buttons of events with mixed modern gradients */}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4">
                    {[
                      { id: 1, label: "Terra LUNA", year: "2022", colorClass: "text-rose-400 hover:border-rose-500" },
                      { id: 2, label: "FTX Crash", year: "2022", colorClass: "text-blue-400 hover:border-blue-500" },
                      { id: 3, label: "Geopolitical", year: "2024", colorClass: "text-amber-400 hover:border-amber-500" },
                      { id: 4, label: "Covid Crash", year: "2020", colorClass: "text-pink-400 hover:border-pink-500" },
                      { id: 5, label: "Mt. Gox Hack", year: "2014", colorClass: "text-fuchsia-400 hover:border-fuchsia-500" },
                    ].map((btn) => {
                      const active = selectedBlackSwanId === btn.id;
                      return (
                        <button
                          key={btn.id}
                          type="button"
                          onClick={() => setSelectedBlackSwanId(btn.id)}
                          className={`p-3 rounded-lg border flex flex-col items-center justify-center cursor-pointer transition-all ${
                            active 
                              ? `bg-[#240a20] border-[#f472b6] shadow-[0_0_15px_rgba(244,114,182,0.3)] scale-[1.03]` 
                              : `bg-[#130312]/50 border-[#44163f] hover:bg-[#3b1237] ${btn.colorClass}`
                          }`}
                        >
                          <span className={`text-[11px] font-black tracking-wide uppercase ${active ? 'text-[#fda4af]' : ''}`}>
                            {btn.label}
                          </span>
                          <span className="text-[9px] text-rose-300/60 font-mono font-bold mt-0.5">{btn.year}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dynamic Render of Selected Black Swan details */}
                  {(() => {
                    const blackSwanDataList = [
                      {
                        id: 1,
                        title: "१. टेरा लुना र UST डि-पेग्ड क्र्यास (Terra LUNA Collapse)",
                        englishTitle: "Terra LUNA & UST Algorithmic Protocol Collapse",
                        date: "May 2022",
                        badge: "सिस्टेमिक अर्थपतन (Systemic Failure)",
                        drawdown: -36,
                        capLost: "$60 Billion+ (६० अर्ब डलरभन्दा बढी)",
                        recoveryDays: "Never Recovered (प्रणाली पूरै ध्वस्त)",
                        correlationBeta: "High Chain Contagion / चेन लिक्विडेशन",
                        gradient: "from-rose-500 via-purple-500 to-amber-500",
                        accentGlowColor: "rgba(225,29,72,0.15)",
                        nepaliExplanation: "अल्गोरिथमिक स्थिर मुद्रा (UST) को डलरसँगको १:१ को सम्बन्ध भत्किएर मूल्य शून्यमा झर्दा बजारबाट ६० अर्ब डलर भन्दा बढी पूँजी तत्काल गायब भयो। सेल्सियस (Celsius), थ्री एरोज क्यापिटल (3AC), र भोयाजर (Voyager) जस्ता नामी कर्जा प्रदायकहरू धमाधम टाट पल्टिए। बिटकोइनको मूल्य केही हप्तामै $३९,००० बाट खसेर $२५,००० मा पुग्यो।",
                        englishExplanation: "The de-pegging of algorithmic stablecoin UST caused a hyper-inflationary death spiral in LUNA, erasing over $60B from the ecosystem. It triggered a massive domino effect, leading to the liquidation of Three Arrows Capital (3AC), Celsius, and Voyager, dragging BTC down from $39k to $25k in weeks.",
                        lessonNepali: "भविष्यको प्रभाव (Future Market Impact): अल्गोरिथमिक स्थिर मुद्रा (Unbacked Yields) माथि आँखा चिम्लेर गरेको लगानी सधैं विनाशकारी हुन सक्छ। नयाँ बुल रनमा आउने यस्ता अप्राकृतिक ब्याजदर दिने प्रोजेक्टहरूबाट भविष्यमा सचेत रहनुपर्दछ। प्रणालीगत पतनले सम्पूर्ण बजारलाई महिनौंसम्म तल तान्छ।",
                        lessonEnglish: "Future Market Impact: Uncollateralized synthetic yields will face severe regulatory crackdowns in the future. Expect massive volatility whenever similar untested stable-asset structures gain sudden dominance."
                      },
                      {
                        id: 2,
                        title: "२. FTX एक्सचेन्ज र अलामेडा घोटाला (FTX/Alameda Collapse)",
                        englishTitle: "FTX Exchange Liquidation & Alameda Research Fraud",
                        date: "November 2022",
                        badge: "लिक्विडिटी संकट र फ्रड (Custody Insolvency)",
                        drawdown: -26,
                        capLost: "$150 Billion+ (१५० अर्ब डलरभन्दा बढी)",
                        recoveryDays: "३८० दिन (आंशिक बजार चक्र रिकभरी)",
                        correlationBeta: "Extremely High Custody Risk / साख विनाश",
                        gradient: "from-blue-500 via-indigo-500 to-pink-500",
                        accentGlowColor: "rgba(59,130,246,0.15)",
                        nepaliExplanation: "विश्वकै दोस्रो ठूलो अन-चेन एक्सचेन्ज FTX ले अवैध रूपमा ग्राहकहरूको अर्बौं डलरको कोष आफ्नो सहायक ट्रेडिंग डेस्क 'अलामेडा रिसर्च' मा स्थानान्तरण गरी नोक्सान बेहोरेपछि टाट पल्टियो। बिटकोइन आफ्नो चक्रकै अन्तिम न्यूनतम विन्दु $१५,४७६ सम्म खस्कन पुग्यो। मानिसहरूले ठूलो मात्रामा केन्द्रीय एक्सचेन्जबाट आफ्नो सम्पत्ति निकाले।",
                        englishExplanation: "FTX, the world's second-largest centralized exchange, collapsed after secretly lending billions of user funds to its sister trading firm Alameda Research to cover massive trading losses. This triggered a severe industry-wide trust crisis and drove Bitcoin to its cyclical bottom at $15,476.",
                        lessonNepali: "भविष्यको प्रभाव (Future Market Impact): यस घटनाले लगानीकर्ताहरूलाई विकेन्द्रीकृत प्रणाली (DeFi) र हार्डवेयर वालेट (Self-Custody) तर्फ डोर्याउनेछ। भविष्यका 'ह्वेल' ट्रान्सफरहरू अझै पारदर्शी बन्नेछन् भने केन्द्रीय एक्सचेन्जमाथिको नियमन थप कडा हुनेछ।",
                        lessonEnglish: "Future Market Impact: Accelerates the global shift towards strictly audited DEXs and self-custodial hardware wallets. Centralized exchange reliance will face continuous vulnerability tests in the coming cycles."
                      },
                      {
                        id: 3,
                        title: "३. इरान-इसराइल द्वन्द्व र भू-राजनीतिक धक्का (Iran-Israel Shockwave)",
                        englishTitle: "Iran-Israel Geopolitical Armed Escalation",
                        date: "April 2024",
                        badge: "भू-राजनीतिक सैनिक टकराव (Geopolitical Military Conflict)",
                        drawdown: -16,
                        capLost: "$180 Billion+ (१८० अर्ब डलरभन्दा बढी)",
                        recoveryDays: "२४ दिन (द्रुत गतिमा बाउन्स ब्याक)",
                        correlationBeta: "High Macro Correlation / अल्पकालीन मन्दी",
                        gradient: "from-amber-500 via-orange-600 to-red-500",
                        accentGlowColor: "rgba(245,158,11,0.15)",
                        nepaliExplanation: "मध्यपूर्वमा एकाएक हवाई हमला र सैनिक तनाव चुलिएपछि सिङ्गो जोखिम-आधारित वित्तीय बजारमा तत्काल नगद डलर र सुनको तर्फ आकर्षण बढ्यो र क्रिप्टोबाट पूँजी बाहिरियो। केवल २४ घण्टा भित्र बिटकोइन १५% भन्दा धेरैले खस्यो र २.५ अर्ब डलरभन्दा धेरै लेभरेज्ड बाइ पोजिसन (long positions) हरू निमेषभरमै शून्य (liquidate) भए।",
                        englishExplanation: "A sudden military escalation in the Middle East with airstrikes triggered worldwide derisking. Institutional and retail buyers scrambled for cash and sovereign bonds, liquidating leverage positions. BTC fell over 15% in a single day, wiping out $2.5B in leveraged long contracts.",
                        lessonNepali: "भविष्यको प्रभाव (Future Market Impact): भू-राजनीतिक युद्ध र द्वन्द्वको समयमा बिटकोइनलाई 'डिजिटल सुन' मानिएता पनि छोटो अवधिको लागि नगद अभावले बजारमा ठूलो उतारचढाव (Drawdown) सधैं ल्याउनेछ। यस्तो अवस्थामा अत्याधिक लीभरेज (margin) राख्नु घातक हुन्छ।",
                        lessonEnglish: "Future Market Impact: Until global regulatory adoption crystallizes, macro proxy wars will consistently violently disrupt crypto markets in the short-term before acting as long-term safe haven catalysts."
                      },
                      {
                        id: 4,
                        title: "४. कोरोना महामारी 'कालो बिहीबार' (Covid Black Thursday)",
                        englishTitle: "Global Pandemic Liquidity Panic (Black Thursday)",
                        date: "March 12, 2020",
                        badge: "विश्वव्यापी तरलता संकट (Multi-Asset Global Crash)",
                        drawdown: -52,
                        capLost: "$110 Billion+ (११० अर्ब डलरभन्दा बढी)",
                        recoveryDays: "५५ दिन (ऐतिहासिक तरलता प्रवाह र्याली)",
                        correlationBeta: "Systemic Cash Liquidation Beta / तरलता संकट",
                        gradient: "from-red-500 via-rose-500 to-indigo-500",
                        accentGlowColor: "rgba(239,68,68,0.15)",
                        nepaliExplanation: "कोरोना महामारी वैश्विक स्तरमा फैलिएर लकडाउन घोषणा हुँदा सेयर बजार र बन्ड बजारमा ऐतिहासिक पहिरो गयो र लगानीकर्ताहरू हतारिएर नगद जोगाउन सबै मालमत्ता बेच्न थाले। बिटकोइन केवल एकै दिन ५०% भन्दा बढीले घटेर $८,००० बाट $३,८०० सम्म झर्यो। यद्यपि, यस व्यापक तरलता संकटपछि नै अहिलेसम्मकै ठूलो बुल रन (Bull Run) सुरु भएको थियो।",
                        englishExplanation: "A global multi-asset liquidation event occurred as COVID-19 was declared a global pandemic. Investors sold off gold, equities, and crypto to capture US Dollar liquidity. Bitcoin plummeted over 50% in 24 hours to a low of $3,800 before experiencing a historic post-stimulus upward rally.",
                        lessonNepali: "भविष्यको प्रभाव (Future Market Impact): विश्वव्यापी चरम महामारी अवस्था (Pandemic Level Shock) ले गर्दा उत्पन्न हुने बजार प्यानिकमा सबैभन्दा धेरै गिरावट आउँछ। तर केन्द्रीय बैंकहरूले छाप्ने नयाँ मुद्रा (Stimulus) ले लगत्तै ठूलो ऐतिहासिक वृद्धिको थालनी गराउँछ।",
                        lessonEnglish: "Future Market Impact: Global existential threats force immediate cash capitulation, but the subsequent infinite quantitative easing universally ignites generational inflationary mega-cycles across risk assets."
                      },
                      {
                        id: 5,
                        title: "५. माउन्ट गक्स ८,५०,००० बिटकोइन लुटपाट (Mt. Gox Hack)",
                        englishTitle: "Mt. Gox Hack & Sovereign Custody Loss",
                        date: "February 2014",
                        badge: "ऐतिहासिक वृहत एक्सचेन्ज ह्याक (Exchange Security Loophole)",
                        drawdown: -85,
                        capLost: "$450 Million (त्यस समयमा)",
                        recoveryDays: "१,१०० दिन (बहु-वर्षीय मन्दी)",
                        correlationBeta: "High Industry Survival Panic System / मन्दी काल",
                        gradient: "from-fuchsia-600 via-purple-600 to-indigo-600",
                        accentGlowColor: "rgba(217,70,239,0.15)",
                        nepaliExplanation: "तत्कालीन समयमा विश्वको ७०% भन्दा बढी बिटकोइन व्यापार एक्लै धान्ने जापानी एक्सचेन्ज माउन्ट गक्सबाट ८,५०,००० बिटकोइन ह्याक भई चोरी भयो। बिटकोइनको मूल्य ८०% भन्दा কমপক্ষে खसेर धेरै वर्षसम्म चरम मन्दी छायो। ८ लाख ५० हजार बिटकोइनको अदालती पुन:प्राप्ति र बिक्रीको त्रासले बजारलाई पछिल्ला १० वर्षसम्म सताइरह्यो।",
                        englishExplanation: "Mt. Gox, which handled 70%+ of all global Bitcoin volumes, filed for bankruptcy after disclosing a theft of 850,000 Bitcoins. This sparked a multi-year deep bear market where Bitcoin fell 85% and introduced regulatory and custody fears that lasted for a decade.",
                        lessonNepali: "भविष्यको प्रभाव (Future Market Impact): साइबर सुरक्षामा हुने त्रुटीले बजारमा लामो समयको चिसो (Crypto Winter) ल्याउन सक्छ। संस्थागत स्तरमा भण्डारण सुरक्षित नबनाएसम्म यस्ता 'ह्याक फ्ल्याश क्राश' का जोखिम सधैं रहनेछन्।",
                        lessonEnglish: "Future Market Impact: Core infrastructure hacks inherently introduce severe multi-year confidence erosion. As institutional frameworks mature, this risk shifts primarily towards unaudited DeFi smart contracts."
                      }
                    ];

                    const activeEvent = blackSwanDataList.find(x => x.id === selectedBlackSwanId) || blackSwanDataList[0];

                    return (
                      <div 
                        style={{ boxShadow: `0 10px 40px -10px ${activeEvent.accentGlowColor}` }}
                        className="bg-[#240a20] border-2 border-[#44163f] rounded-xl p-6 transition-all duration-300 animate-in fade-in duration-500 hover:border-pink-500/30 mt-2 relative overflow-hidden text-left"
                      >
                        {/* Elegant background color accents */}
                        <div className="absolute top-0 right-0 w-36 h-36 bg-[#f472b6]/10 rounded-full filter blur-[50px] pointer-events-none" />

                        {/* Title and Badge */}
                        <div className="flex flex-col md:flex-row justify-between items-start gap-3 border-b border-[#44163f] pb-4 mb-4">
                          <div>
                            <span className="text-[10px] uppercase font-black tracking-widest text-[#fda4af] bg-[#f472b6]/10 border border-[#f472b6]/20 px-2.5 py-1 rounded-sm">
                              {activeEvent.badge}
                            </span>
                            <h4 className="text-[15px] md:text-base font-black text-[#f5ebe4] tracking-wide mt-2">
                              {activeEvent.title}
                            </h4>
                            <p className="text-[11px] text-rose-300/80 font-medium font-sans italic opacity-90 mt-0.5">
                              {activeEvent.englishTitle}
                            </p>
                          </div>
                          <div className="bg-[#130312]/80 border border-[#44163f] px-3 py-1.5 rounded text-right flex flex-col justify-center min-w-[100px]">
                            <span className="text-[9px] font-black text-rose-300/50 uppercase tracking-widest block">समय (Date)</span>
                            <span className="text-[11px] font-bold text-[#f5ebe4] font-mono block">{activeEvent.date}</span>
                          </div>
                        </div>

                        {/* Specific Numerical Impact Metrics */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5 mb-5 mt-2 font-sans font-medium">
                          <div className="bg-[#130312]/70 border border-[#44163f] rounded p-3 text-center transition-all hover:bg-[#130312]">
                            <span className="text-[9px] text-rose-300/60 font-extrabold uppercase tracking-wider block mb-1">
                              मूल्य गिरावट (Price crash)
                            </span>
                            <span className="text-lg md:text-xl font-mono font-black text-red-500">
                              {activeEvent.drawdown}%
                            </span>
                          </div>
                          <div className="bg-[#130312]/70 border border-[#44163f] rounded p-3 text-center transition-all hover:bg-[#130312]">
                            <span className="text-[9px] text-rose-300/60 font-extrabold uppercase tracking-wider block mb-1">
                              गुमेको पूँजी (Market Cap Lost)
                            </span>
                            <span className="text-xs md:text-[13px] font-mono font-black text-amber-500">
                              {activeEvent.capLost}
                            </span>
                          </div>
                          <div className="bg-[#130312]/70 border border-[#44163f] rounded p-3 text-center transition-all hover:bg-[#130312]">
                            <span className="text-[9px] text-rose-300/60 font-extrabold uppercase tracking-wider block mb-1">
                              पुनःप्राप्ति समय (Recovery)
                            </span>
                            <span className="text-xs md:text-[13px] font-semibold text-emerald-400">
                              {activeEvent.recoveryDays}
                            </span>
                          </div>
                          <div className="bg-[#130312]/70 border border-[#44163f] rounded p-3 text-center transition-all hover:bg-[#130312]">
                            <span className="text-[9px] text-rose-300/60 font-extrabold uppercase tracking-wider block mb-1">
                              चक्र रिस्क (Risk Beta)
                            </span>
                            <span className="text-[11px] font-black text-[#fda4af] truncate block">
                              {activeEvent.correlationBeta}
                            </span>
                          </div>
                        </div>

                        {/* Deep Explanation Tabs (Nepali & English Side-by-side) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-2">
                          <div className="p-4 rounded-lg bg-[#130312]/55 border border-[#44163f] flex flex-col justify-between">
                            <div>
                              <strong className="text-xs text-[#fda4af] uppercase tracking-wider block mb-2 font-black border-b border-[#44163f] pb-1 flex items-center gap-1">
                                🇳🇵 घटनाको अन-चेन विश्लेषण (Nepali)
                              </strong>
                              <p className="text-[11px] text-rose-100/90 leading-relaxed text-justify">
                                {activeEvent.nepaliExplanation}
                              </p>
                            </div>
                            <div className="mt-4 pt-3.5 border-t border-[#44163f] text-[11px] text-amber-400 font-bold leading-normal flex items-start gap-1.5">
                              <Target className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <span>{activeEvent.lessonNepali}</span>
                            </div>
                          </div>

                          <div className="p-4 rounded-lg bg-[#130312]/55 border border-[#44163f] flex flex-col justify-between">
                            <div>
                              <strong className="text-xs text-rose-400 uppercase tracking-wider block mb-2 font-black border-b border-[#44163f] pb-1 flex items-center gap-1">
                                🇺🇸 Technical Breakdown (English)
                              </strong>
                              <p className="text-[11px] text-rose-200/80 leading-relaxed text-justify">
                                {activeEvent.englishExplanation}
                              </p>
                            </div>
                            <div className="mt-4 pt-3.5 border-t border-[#44163f] text-[11px] text-[#fda4af] font-bold leading-normal flex items-start gap-1.5">
                              <Target className="w-4 h-4 text-[#fda4af] shrink-0 mt-0.5" />
                              <span>{activeEvent.lessonEnglish}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        </main>

        {/* 3. ANALYTICS SIDEBAR (30%) */}
        <aside className="w-[30%] bg-[#fdf8f7] border-l border-slate-300 p-[20px] flex flex-col gap-5 relative overflow-y-auto overflow-x-hidden text-slate-800">
          {/* Action Header */}
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-xs font-black uppercase text-slate-500 tracking-wider">
              जोखिम नियन्त्रण कक्ष (Ledger Cockpit)
            </h3>
            <h2 className="text-md font-black text-rose-950 mt-1 uppercase">
              DCA Cascade Configuration
            </h2>
          </div>

          {/* Interactive Profile controls */}
          <div className="bg-white border border-slate-300 rounded-lg p-4 flex flex-col gap-4 shadow-sm">
            <div>
              <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider block mb-1">
                Risk Strategy Selection (थ्रेड जोखिम नमूना)
              </label>
              <div className="grid grid-cols-3 gap-1.5 mt-1">
                {['Conservative', 'Moderate', 'Aggressive'].map((level) => {
                  const active = userProfile.riskProfile === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setUserProfile({ ...userProfile, riskProfile: level })}
                      className={`py-1.5 px-1 rounded text-[10px] font-black uppercase cursor-pointer border transition-all ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white shadow-sm font-black scale-[1.02]'
                          : 'bg-slate-50 border-slate-300 hover:bg-slate-100 text-slate-600'
                      }`}
                    >
                      {level === 'Conservative' ? 'रूढिवादी' : level === 'Moderate' ? 'मध्यम' : 'आक्रामक'}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Budget Adjustment */}
            <div>
              <div className="flex justify-between items-center text-[10px] font-black uppercase text-slate-500 tracking-wider mb-1">
                <span>DCA Investment Budget (लगानी बजेट)</span>
                <span className="font-mono text-pink-600 font-black text-xs">${userProfile.budget.toLocaleString()} USD</span>
              </div>
              <input
                type="range"
                min="1000"
                max="50000"
                step="1000"
                value={userProfile.budget}
                onChange={(e) => setUserProfile({ ...userProfile, budget: Number(e.target.value) })}
                className="w-full accent-pink-500 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
              />
              <div className="flex justify-between text-[9px] text-slate-400 font-bold mt-1">
                <span>$1,000</span>
                <span>$25,000</span>
                <span>$50,000</span>
              </div>
            </div>
          </div>

          {!activeAsset ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center mt-[40px] bg-white border border-slate-300 rounded-lg shadow-sm">
              <Crosshair className="w-12 h-12 mb-4 opacity-50 text-slate-400 animate-pulse" />
              <p className="font-bold uppercase text-[10px] tracking-[1px]">Select Asset from Left Matrix to Deploy Limits</p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-[16px] animate-in fade-in duration-300">
              {/* Asset Information block */}
              <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-2 border-b border-slate-100 pb-1.5">
                  लाइभ बजार मूल्य म्याट्रिक्स (Asset Status: {activeAsset.asset}/USD)
                </div>
                <div className="flex justify-between items-center mb-2 text-xs">
                  <span className="text-slate-600 font-bold">Current Spot Price:</span>
                  <span className="font-mono font-black text-slate-900">${activeAsset.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between items-center mb-2 text-xs">
                  <span className="text-slate-600 font-bold">Volatility Index (ATR):</span>
                  <span className="font-mono text-slate-800 font-semibold">${activeAsset.atr.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-600 font-bold">Micro Resistance (VAH):</span>
                  <span className="font-mono text-pink-600 font-black">${activeAsset.vah.toLocaleString()}</span>
                </div>
              </div>

              {/* Dynamic DCA allocation block */}
              <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-2 border-b border-slate-100 pb-1.5 flex justify-between items-center">
                  <span>DCA Cascade Tranches (पूर्वानुमान समूह)</span>
                  <span className="text-pink-600 font-black font-mono">{(userProfile.riskProfile === 'Aggressive' || activeAsset.isAboveEma) ? "60/40 Split" : "50/50 Split"}</span>
                </div>

                <div className="mb-2.5">
                  <p className="text-[10px] text-slate-500 flex items-start gap-1 leading-normal">
                    <Activity className="w-3 h-3 text-pink-500 shrink-0 mt-0.5" />
                    <span>Dynamic buy targets based on {userProfile.riskProfile} risk model offsets.</span>
                  </p>
                </div>

                <div className="flex flex-col gap-2 bg-slate-50 p-2.5 rounded border border-slate-200">
                  {userProfile.riskProfile === 'Aggressive' || activeAsset.isAboveEma ? (
                    <>
                      <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200/60">
                        <span className="text-slate-600 font-bold">HVN-1 (Daily - 60%):</span>
                        <span className="font-mono font-black text-slate-900">${(activeAsset.hvn1 * 0.97).toFixed(2)} <span className="text-slate-400 text-[10px]">(${Math.round(userProfile.budget * 0.6).toLocaleString()})</span></span>
                      </div>
                      <div className="flex justify-between text-xs pt-0.5">
                        <span className="text-slate-600 font-bold">HVN-2 (Weekly - 40%):</span>
                        <span className="font-mono font-black text-slate-900">${(activeAsset.hvn2 * 0.97).toFixed(2)} <span className="text-slate-400 text-[10px]">(${Math.round(userProfile.budget * 0.4).toLocaleString()})</span></span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex justify-between text-xs pb-1.5 border-b border-slate-200/60">
                        <span className="text-slate-600 font-bold">HVN-2 (Weekly - 50%):</span>
                        <span className="font-mono font-black text-slate-900">${(activeAsset.hvn2 * 0.97).toFixed(2)} <span className="text-slate-400 text-[10px]">(${Math.round(userProfile.budget * 0.5).toLocaleString()})</span></span>
                      </div>
                      <div className="flex justify-between text-xs pt-0.5">
                        <span className="text-slate-600 font-bold">HVN-3 (Macro - 50%):</span>
                        <span className="font-mono font-black text-slate-900">${(activeAsset.hvn3 * 0.97).toFixed(2)} <span className="text-slate-400 text-[10px]">(${Math.round(userProfile.budget * 0.5).toLocaleString()})</span></span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Trailing stop status */}
              <div className="bg-white border border-slate-300 rounded-lg p-4 shadow-sm">
                <div className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-2 border-b border-slate-100 pb-1.5 flex justify-between">
                  <span>Trailing Take Profit (नाफा सुरक्षा)</span>
                  <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[8px] font-black rounded">ACTIVE</span>
                </div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-500 font-bold">LVN Gap Tolerance:</span>
                  <span className="font-mono text-slate-800">1.5% Offset</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500 font-bold">Target Stop Level:</span>
                  <span className="font-mono font-bold text-slate-900">${activeAsset.vah.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
                </div>
              </div>

              {/* Deployment / Execution log container */}
              <div className="mt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setIsSimulating(true);
                    setTimeout(() => {
                      setIsSimulating(false);
                      setSimulatedLogs(prev => [`[${new Date().toLocaleTimeString()}] ORDER DEPLOYED: ${activeAsset.asset} limits set at ${userProfile.riskProfile} with $${userProfile.budget.toLocaleString()}!`, ...prev]);
                    }, 800);
                  }}
                  className="w-full bg-slate-900 text-white font-black uppercase text-[11px] tracking-wider py-3 px-4 rounded-lg cursor-pointer hover:bg-slate-800 shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5 border-none"
                >
                  {isSimulating ? (
                    <span className="animate-pulse">Deploying Order Grid...</span>
                  ) : (
                    <>
                      <Target className="w-4 h-4 text-pink-400" />
                      <span>Deploy Order Cascade (अर्डर दर्ता गर्नुहोस्)</span>
                    </>
                  )}
                </button>
              </div>

              {/* Simulation Response Screen */}
              {simulatedLogs.length > 0 && (
                <div className="bg-slate-900 rounded p-2.5 text-left border border-slate-800 mt-1">
                  <div className="text-[9px] text-pink-400 uppercase font-black tracking-widest mb-1.5 flex justify-between items-center">
                    <span>On-Chain Ledger Stream</span>
                    <button onClick={() => setSimulatedLogs([])} className="text-[8px] hover:text-white uppercase font-bold text-slate-500 border-none bg-transparent cursor-pointer">Clear</button>
                  </div>
                  <div className="max-h-20 overflow-y-auto font-mono text-[9px] text-emerald-400 leading-normal flex flex-col gap-1">
                    {simulatedLogs.map((logStr, idx) => (
                      <div key={idx} className="border-b border-slate-800/40 pb-1 last:border-0">{logStr}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Circuit Breaker Button */}
          <button 
            type="button"
            onClick={triggerCircuitBreaker}
            className={`mt-auto bg-rose-600 text-white px-[12px] py-[12px] rounded-lg font-extrabold tracking-[1px] text-[10px] uppercase flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 border border-rose-450 cursor-pointer w-full shrink-0 ${isCircuitBreaker ? 'animate-bounce bg-red-700 border-red-550' : 'hover:bg-rose-700'}`}
          >
            <ShieldAlert className="w-4 h-4 text-white" />
            <span>{isCircuitBreaker ? "Armed - Circuit Active" : "Black Swan Circuit Breaker (सक्रिय गर्नुहोस्)"}</span>
          </button>
        </aside>
      </div>

      {/* Macro Detail Modal in Nepali */}
      {macroExplanation && (
        <div className="fixed inset-0 z-50 bg-[#130312]/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#240a20] border border-[#44163f] rounded-lg p-6 max-w-lg w-full relative shadow-2xl animate-in zoom-in-95 duration-250">
            <button 
              type="button" 
              onClick={() => setMacroExplanation(null)} 
              className="absolute top-4 right-4 text-rose-300/60 hover:text-[#fda4af] text-lg font-bold bg-transparent border-none cursor-pointer"
            >
              ✕
            </button>
            <div className="flex items-center gap-2 mb-4">
              <Hexagon className="text-[#fda4af] w-5 h-5 animate-spin" />
              <h2 className="text-[14px] md:text-[15px] font-black text-[#f5ebe4] uppercase tracking-wider m-0">
                {macroExplanation.nepaliTitle}
              </h2>
            </div>
            <div className="bg-[#130312] border border-[#44163f] rounded p-3 mb-4 flex justify-between items-center">
              <span className="text-[10px] text-rose-300/60 uppercase font-bold">हालको अवस्था / दर:</span>
              <span className="text-xs font-mono font-bold text-[#fda4af]">{macroExplanation.value}</span>
            </div>
            <p className="text-[12px] text-rose-200/90 leading-relaxed mb-4 whitespace-pre-line font-medium border-b border-[#44163f]/60 pb-4">
              {macroExplanation.explanation}
            </p>
            <div className="bg-[#130312]/60 rounded-lg p-4 border border-[#44163f] mb-6">
              <div className="flex flex-col gap-1.5 mb-3 border-b border-[#44163f]/60 pb-2.5">
                <div className="text-[10px] font-black tracking-widest uppercase text-amber-400 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-amber-400" /> भविष्यको बजारमा यसको प्रभाव (Future Market Impact)
                </div>
              </div>
              <p className="text-[11px] text-rose-100/90 leading-relaxed text-justify mb-3 font-semibold">
                {macroExplanation.futureImpact}
              </p>
              <div className="bg-[#240a20] rounded p-2.5 border-l-2 border-[#fda4af]">
                <p className="text-[10px] text-[#fda4af]/90 leading-relaxed italic m-0">
                  <strong className="text-[#f5ebe4] font-black not-italic block mb-0.5">English Analysis:</strong> {macroExplanation.futureImpactEn}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button 
                type="button" 
                onClick={() => setMacroExplanation(null)}
                className="bg-[#f472b6] hover:bg-[#fda4af] text-[#130312] px-4 py-2 rounded text-xs font-black uppercase tracking-wider border-none cursor-pointer active:scale-95 transition-all"
              >
                बन्द गर्नुहोस् (Close)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface MacroTickerProps {
  symbol: string;
  value: number;
  change: number;
  isAlert?: boolean;
}

function MacroTicker({ symbol, value, change, isAlert = false }: MacroTickerProps) {
  const isUp = change >= 0;
  return (
    <div className={`flex items-center gap-[4px] ${isAlert ? 'text-amber-400 font-bold' : ''}`}>
      <span className="text-[#f1f5f9]">{symbol}</span>
      <span className={isUp ? 'text-[#10b981]' : 'text-[#f43f5e]'}>{value}</span>
    </div>
  );
}

interface LimitRowProps {
  tranche: string;
  pct: string;
  limit: string | number;
  amount: string | number;
}

function LimitRow({ tranche, pct, limit, amount }: LimitRowProps) {
  const [baseTranche] = tranche.split('(');
  return (
    <div className="flex justify-between mb-[6px] text-[12px]">
      <span className="text-[#f1f5f9]"><span className="uppercase">{baseTranche.trim()}</span> (${limit})</span>
      <span className="text-[#f1f5f9]">${amount ? Number(amount).toLocaleString() : '0'}</span>
    </div>
  );
}

