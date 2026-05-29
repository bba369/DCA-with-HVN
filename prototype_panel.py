import pandas as pd
import numpy as np
import time
from typing import Dict, List, Literal, Optional

# ==============================================================================
# SECTION 2: PRODUCTION-READY PYTHON PROTOTYPE
# Pro-Trader HVN Strategic DCA Panel - Backend Logic
# ==============================================================================

class MarketDataEngine:
    """
    Simulates a real-time market environment for 30 major non-stablecoins.
    Provides mock volume profile data and macro overlay filters.
    """
    def __init__(self):
        self.assets = [
            'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'AVAX', 'DOGE', 'DOT', 'LINK',
            'SUI', 'NEAR', 'APT', 'MATIC', 'LTC', 'BCH', 'ICP', 'UNI', 'ATOM', 'XLM',
            'ARB', 'OP', 'FIL', 'INJ', 'RNDR', 'TIA', 'HBAR', 'VET', 'MKR', 'STX'
        ]
        
    def fetch_market_data(self) -> pd.DataFrame:
        """
        Generates simulated market state including Price, 200-EMA, HVN/LVN, and funding rates.
        """
        data = []
        for asset in self.assets:
            base_price = np.random.uniform(10, 60000) if asset == 'BTC' else \
                         np.random.uniform(100, 3000) if asset == 'ETH' else \
                         np.random.uniform(0.5, 100)
                         
            # Simulate current market conditions relative to 200-EMA
            price = round(base_price + np.random.normal(0, base_price * 0.05), 2)
            ema_200 = round(base_price, 2)
            
            # Volume Profile Simulation
            hvn_1 = round(base_price * 0.95, 2)     # Daily HVN
            hvn_2 = round(base_price * 0.85, 2)     # Weekly HVN
            hvn_3 = round(base_price * 0.70, 2)     # Macro Capitulation HVN
            vah = round(base_price * 1.10, 2)       # Value Area High Resistance
            
            funding_rate = round(np.random.uniform(-0.01, 0.05), 4) # High funding indicates overleveraged longs
            atr = round(price * np.random.uniform(0.02, 0.08), 2)
            
            data.append({
                'Asset': asset,
                'Price': price,
                '200_EMA': ema_200,
                'ATR': atr,
                'HVN_1': hvn_1,
                'HVN_2': hvn_2,
                'HVN_3': hvn_3,
                'VAH': vah,
                'Funding_Rate': funding_rate,
                'State': 'Above EMA' if price > ema_200 else 'Below EMA'
            })
            
        return pd.DataFrame(data)

    def get_macro_overlay(self) -> Dict[str, float]:
        """
        Returns live macro indicators to dictate risk-on / risk-off conditions.
        """
        return {
            'DXY': round(104.5 + np.random.normal(0, 0.5), 2),
            'SPX': round(5100 + np.random.normal(0, 50), 2),
            'IXIC': round(16100 + np.random.normal(0, 100), 2),
            'VIX': round(22.5 + np.random.normal(0, 2), 2),
            'US10Y': round(4.25 + np.random.normal(0, 0.1), 3)
        }


class DCAPlanCalculator:
    """
    Calculates exact strategic allocations and limit orders for an asset 
    based on its Volume Profile, Trend (200-EMA), and Macro overlay.
    """
    def __init__(self, risk_profile: Literal['Conservative', 'Aggressive'] = 'Conservative'):
        self.risk_profile = risk_profile

    def calculate_plan(self, asset_data: pd.Series, macro_data: Dict[str, float], total_budget: float) -> pd.DataFrame:
        """
        Executes the Core Strategy Logic to output exact limit order placements.
        """
        price = asset_data['Price']
        ema_200 = asset_data['200_EMA']
        
        # Base limits
        hvn_1 = asset_data['HVN_1']
        hvn_2 = asset_data['HVN_2']
        hvn_3 = asset_data['HVN_3']
        funding_rate = asset_data['Funding_Rate']
        
        allocations = []
        
        # --- Macro & Funding Overlay Penalty ---
        # If DXY > 104 and VIX > 22, we anticipate a flush. Drop limits by 3%.
        macro_penalty = 0.0
        if macro_data['DXY'] > 104.0 and macro_data['VIX'] > 22.0:
            macro_penalty += 0.03
            
        # High leverage penalty: if funding > 0.02 (very high long leverage)
        if funding_rate > 0.02:
            macro_penalty += 0.03
            
        # Apply structural drop
        hvn_1 *= (1 - macro_penalty)
        hvn_2 *= (1 - macro_penalty)
        hvn_3 *= (1 - macro_penalty)
        
        note_suffix = f"(Adjusted -{macro_penalty * 100:.1f}%% for Macro/Funding)" if macro_penalty > 0 else ""

        # --- Strategy Logic ---
        if price > ema_200:
            # Aggressive DCA: Up-trend pullback buying
            allocations.append({
                'Tranche': 'Daily HVN 1',
                'Limit_Price': round(hvn_1, 2),
                'Allocation_Pct': 0.60,
                'USD_Amount': total_budget * 0.60,
                'Token_Amount': round((total_budget * 0.60) / hvn_1, 4),
                'Notes': f'Aggressive DCA Entry {note_suffix}'
            })
            allocations.append({
                'Tranche': 'Weekly HVN 2',
                'Limit_Price': round(hvn_2, 2),
                'Allocation_Pct': 0.40,
                'USD_Amount': total_budget * 0.40,
                'Token_Amount': round((total_budget * 0.40) / hvn_2, 4),
                'Notes': f'Deep Support Entry {note_suffix}'
            })
        else:
            # Defensive DCA: Down-trend deep value hunting (bypass HVN 1 entirely)
            allocations.append({
                'Tranche': 'Weekly HVN 2',
                'Limit_Price': round(hvn_2, 2),
                'Allocation_Pct': 0.50,
                'USD_Amount': total_budget * 0.50,
                'Token_Amount': round((total_budget * 0.50) / hvn_2, 4),
                'Notes': f'Defensive DCA Entry {note_suffix}'
            })
            allocations.append({
                'Tranche': 'Macro Capitulation HVN 3',
                'Limit_Price': round(hvn_3, 2),
                'Allocation_Pct': 0.50,
                'USD_Amount': total_budget * 0.50,
                'Token_Amount': round((total_budget * 0.50) / hvn_3, 4),
                'Notes': f'Black Swan Sweep Entry {note_suffix}'
            })
            
        return pd.DataFrame(allocations)


class TrailingTakeProfitEngine:
    """
    State-machine for processing incoming price ticks and managing active trailing stops.
    """
    def __init__(self, vah_resistance: float, is_lvn_zone: bool):
        self.vah_resistance = vah_resistance
        self.is_active = False
        self.trail_deviation = 0.015 if is_lvn_zone else 0.035 # Tighter in gaps, wider in choppy heavy nodes
        self.highest_price = 0.0
        self.stop_price = 0.0
        
    def process_tick(self, current_price: float):
        if not self.is_active:
            # Check for activation (crossing VAH Resistance)
            if current_price >= self.vah_resistance:
                self.is_active = True
                self.highest_price = current_price
                self.stop_price = self.highest_price * (1 - self.trail_deviation)
                print(f"[TTP ENGINE] ACTIVATED! Price {current_price} crossed VAH {self.vah_resistance}. Initial Stop: {self.stop_price:.2f}")
            else:
                print(f"[TTP ENGINE] Waiting. Current: {current_price} | VAH: {self.vah_resistance}")
        else:
            # Active trailing logic
            if current_price > self.highest_price:
                self.highest_price = current_price
                self.stop_price = self.highest_price * (1 - self.trail_deviation)
                print(f"[TTP ENGINE] TRAIL UPDATED! New High: {self.highest_price:.2f} | New Stop: {self.stop_price:.2f}")
            elif current_price <= self.stop_price:
                print(f"[TTP ENGINE] 🔥 STOP TRIPPED! Executing Take Profit at {current_price:.2f} (Highest was {self.highest_price:.2f})")
                self.is_active = False # Reset or complete
            else:
                print(f"[TTP ENGINE] Active. Price: {current_price:.2f} | Stop: {self.stop_price:.2f}")


# ==============================================================================
# MAIN DEMONSTRATION BLOCK
# ==============================================================================
if __name__ == "__main__":
    print("==================================================")
    print("PRO-TRADER HVN STRATEGIC DCA PANEL - BACKEND DEMO")
    print("==================================================\n")
    
    # 1. Market Data Generation
    engine = MarketDataEngine()
    market_df = engine.fetch_market_data()
    macro_data = engine.get_macro_overlay()
    
    # Filter to just BTC for demonstration
    btc_data = market_df[market_df['Asset'] == 'BTC'].iloc[0]
    
    print("--- LIVE MACRO CONTEXT ---")
    for k, v in macro_data.items():
        print(f"{k}: {v}")
    print("\n--- BTC ASSET CONDITIONS ---")
    print(btc_data)
    
    # 2. Strategic DCA Plan Generation
    print("\n--- EXECUTING DCA PLAN CALCULATOR ($10,000 BUDGET) ---")
    calculator = DCAPlanCalculator(risk_profile='Conservative')
    plan_df = calculator.calculate_plan(btc_data, macro_data, total_budget=10000.0)
    print(plan_df.to_string(index=False))
    
    # 3. Simulate Trailing Take Profit (TTP) Engine
    print("\n--- SIMULATING VOLATILE UPTREND (TTP ENGINE) ---")
    vah_res = btc_data['VAH']
    
    # Assuming low volume node gap above VAH (highly volatile breakout expected)
    ttp_engine = TrailingTakeProfitEngine(vah_resistance=vah_res, is_lvn_zone=True)
    
    simulated_ticks = [
        vah_res * 0.98,  # Below resistance
        vah_res * 1.01,  # Breakout!
        vah_res * 1.05,  # Pumping
        vah_res * 1.07,  # Peaking
        vah_res * 1.06,  # Small dip
        vah_res * 1.04   # Dump tripping the tight 1.5% stop
    ]
    
    for tick in simulated_ticks:
        ttp_engine.process_tick(tick)
        time.sleep(0.2)
        
    # 4. Circuit Breaker Event
    print("\n🚨 BLACK SWAN CIRCUIT BREAKER INITIATED 🚨")
    print("Canceling all open limit orders across all assets.")
    plan_df.drop(plan_df.index, inplace=True)
    print("Active limit orders remaining:", len(plan_df))
    print("==================================================")
