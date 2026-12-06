/* Gearhead Labs Premium — models for the approved Foundation/Premium schema.
   Pure data and functions: no storage, no network, no DOM. Shared by the adapters and the UI.

   Authority: supabase/migrations 0001-0406 (frozen DATA/GARAGE/VALUE-FOUNDATION + PREMIUM-FOUNDATION).
   Every list below mirrors a database enum, CHECK constraint or column grant; the database remains
   the enforcing authority (RLS, grants, triggers). These rules only stop bad requests early and give
   readable messages. premium/tests verifies them against the real catalog. */
(function(){
  'use strict';
  const GHP = window.GHP = window.GHP || {};

  const deepFreeze = o => { Object.values(o).forEach(v => { if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v); }); return Object.freeze(o); };

  /* ---------------------------------------------------------------- vocabulary (database enums) */
  /* Values are the exact enum labels; labels are what the UI shows. Marine is deliberately absent
     (owner decision 2, migration 0401): it can never be stored. */
  const ENUMS = {
    machine_type: [
      ['automotive', 'Car / truck / SUV / van'], ['motorcycle', 'Motorcycle'], ['atv_three_wheeler', 'ATV / three-wheeler'],
      ['side_by_side_utv', 'Side-by-side (UTV)'], ['snowmobile', 'Snowmobile'], ['go_kart', 'Go-kart'], ['other_custom', 'Other / custom']
    ],
    power_source: [['gasoline', 'Gasoline'], ['diesel', 'Diesel'], ['electric', 'Electric'], ['hybrid', 'Hybrid'], ['other', 'Other']],
    experience_level: [['beginner', 'Beginner'], ['enthusiast', 'Enthusiast'], ['experienced', 'Experienced'], ['professional', 'Professional']],
    unit_system: [['imperial', 'Imperial'], ['metric', 'Metric']],
    component_kind: [
      ['engine', 'Engine'], ['transmission', 'Transmission'], ['transfer_case', 'Transfer case'],
      ['differential_final_drive', 'Differential / final drive'], ['axle', 'Axle'], ['wheel_tire', 'Wheel / tire'], ['other_custom', 'Other / custom']
    ]
  };
  Object.keys(ENUMS).forEach(k => { ENUMS[k] = ENUMS[k].map(([value, label]) => ({ value, label })); });
  const enumValues = name => ENUMS[name].map(e => e.value);
  const labelFor = (name, value) => { const e = (ENUMS[name] || []).find(x => x.value === value); return e ? e.label : ''; };

  /* Values that exist in the frozen enums but are blocked (0401), and columns clients may never send. */
  const BLOCKED_VALUES = { machine_type: ['marine'] };
  const MARINE_COLUMNS = ['marine_type', 'propulsion'];
  const SERVER_CONTROLLED = ['id', 'owner_id', 'account_id', 'created_at', 'updated_at', 'deleted_at', 'baseline_pinned_at', 'result_trust'];

  /* ---------------------------------------------------------------- plans, features and the approved offers (0407)
     ONE paid product: Gearhead Labs Premium. Free is the public calculators only (no Garage, no saved work).
     Premium features: My Garage (vehicles, details, components, Test Setups/Builds), saved calculations, Engineering Lab. */
  const FEATURES = ['engineering_lab', 'saved_calculations', 'garage'];
  const GRANT_SOURCES = ['stripe', 'manual', 'trial', 'promo'];
  /* Mirrors public.plan_offers; display only (Stripe checkout is not implemented). amount is in cents. */
  const PREMIUM_OFFERS = [
    { interval: 'month', currency: 'usd', amount: 599, label: '$5.99/month' },
    { interval: 'year', currency: 'usd', amount: 5999, label: '$59.99/year' }
  ];
  const PREMIUM_PRICE_TEXT = PREMIUM_OFFERS.map(o => o.label).join(' or ');

  /* ---------------------------------------------------------------- Engineering Lab catalog (0406) */
  const ENGINEERING_CATEGORIES = ['Turbo', 'Two-Stroke', 'Valvetrain', 'Chassis', 'Driveline', 'Thermal'];
  const ENGINEERING_CATALOG = [
    ['e01_turbo_compressor_map', 'E01', 'Turbo Compressor Map Builder', 'Turbo'],
    ['e02_turbo_surge_choke_margin', 'E02', 'Turbo Surge / Choke Margin Analyzer', 'Turbo'],
    ['e03_turbo_turbine_matching', 'E03', 'Turbo Turbine Matching Analyzer', 'Turbo'],
    ['e04_turbo_pressure_ratio_stack', 'E04', 'Turbo Pressure-Ratio Stack Analyzer', 'Turbo'],
    ['e05_two_stroke_time_area', 'E05', '2-Stroke Port Time-Area Analyzer', 'Two-Stroke'],
    ['e06_two_stroke_blowdown', 'E06', '2-Stroke Blowdown Analyzer', 'Two-Stroke'],
    ['e07_expansion_chamber_reverse', 'E07', '2-Stroke Expansion-Chamber Reverse Analyzer', 'Two-Stroke'],
    ['e08_valvetrain_dynamic_control', 'E08', 'Valvetrain Dynamic Control Analyzer', 'Valvetrain'],
    ['e09_valve_spring_surge', 'E09', 'Valve Spring Natural-Frequency / Surge Analyzer', 'Valvetrain'],
    ['e10_suspension_kinematics', 'E10', 'Suspension Kinematics Lab', 'Chassis'],
    ['e11_driveline_dynamics', 'E11', 'Driveline Dynamics Lab', 'Driveline'],
    ['e12_radiator_heat_rejection', 'E12', 'Radiator Heat-Rejection Analyzer', 'Thermal'],
    ['e13_intercooler_thermal', 'E13', 'Intercooler Thermal / Pressure-Drop Analyzer', 'Thermal'],
    ['e14_heat_exchanger_matching', 'E14', 'Heat-Exchanger Matching Workbench', 'Thermal']
  ].map(([id, code, name, category]) => ({ id, code, name, category }));
  const ANALYZER_SET = new Set(ENGINEERING_CATALOG.map(a => a.id));
  /* read-only view: a Set itself cannot be frozen */
  const ANALYZER_IDS = Object.freeze({ has: id => ANALYZER_SET.has(id), get size() { return ANALYZER_SET.size; }, values: () => [...ANALYZER_SET] });

  /* ---------------------------------------------------------------- Premium calculators (Free -> Premium migration, 2026-10-06)
     Owner-approved migration of 21 existing Free calculators to Premium (Gearhead_Labs_Premium_Migration_AUDIT.xlsx,
     "RECOMMENDED 21-Item List"; audit ruled out 49 of the originally-proposed 70 as Engineering-Lab duplicates,
     SEO anchors, or basic on-ramp tools that should stay Free). Each one stays visible in the Free calculator
     navigation (unlike the Engineering Lab, which is hidden until entitled) with a Premium indicator, but requires
     an active Premium entitlement to execute. free_companion names the retained Free calculator that is the natural
     on-ramp into it. This is the single source of truth: catalog/build-catalog.js assigns tier from PREMIUM_CALC_IDS,
     and premium-calculator-gating.js (injected into the calculator engine frame) reads PREMIUM_CALCULATORS directly
     from this file at runtime (via window.parent.GHP.models) for both the id set and the promotion copy, so the two
     never drift. */
  const PREMIUM_CALCULATORS = [
    { id: 'advanced_et', name: 'Advanced ET Prediction', free_companion: 'et_mph_prediction',
      promo: 'Use the free ET & MPH Prediction calculator for a quick quarter-mile estimate. Premium’s Advanced ET Prediction refines it with the extra variables that actually move the number.' },
    { id: 'dynamic_compression', name: 'Dynamic Compression Ratio', free_companion: 'static_compression',
      promo: 'Use the free Static Compression Ratio calculator to get your baseline CR. Premium’s Dynamic Compression Ratio accounts for cam timing to show what the engine actually sees.' },
    { id: 'optimal_shift', name: 'Optimal Shift Point', free_companion: 'gear_ratio_speed',
      promo: 'Use the free Gear Ratio Speed and Engine RPM from Speed calculators to understand your gearing. Premium’s Optimal Shift Point turns that into a complete shift-point workflow.' },
    { id: 'portal_gear_reduction', name: 'Portal Gear Reduction', free_companion: 'crawl_ratio',
      promo: 'Use the free Crawl Ratio calculator for standard axle gearing. Premium’s Portal Gear Reduction handles the portal-axle math off-road builds need.' },
    { id: 'master_cylinder', name: 'Master Cylinder Sizing', free_companion: 'brake_torque',
      promo: 'Use the free Brake Torque calculator to establish the baseline. Premium’s Master Cylinder Sizing turns that into a complete bore-sizing and pedal-ratio workflow.' },
    { id: 'brake_rotor_temp', name: 'Brake Rotor Temp Rise', free_companion: 'brake_torque',
      promo: 'Use the free Brake Torque calculator to establish the baseline. Premium’s Brake Rotor Temp Rise analyzes the complete thermal picture — rotor temp, energy and fade, together.' },
    { id: 'turbo_sizing', name: 'Turbo Sizing', free_companion: 'turbo_airflow',
      promo: 'Use the free Turbocharger Airflow calculator to establish your baseline airflow numbers. Premium’s Turbo Sizing turns that into a compressor selection workflow. (For the complete compressor map, see E01 in the Engineering Lab.)' },
    { id: 'hp_cr_change', name: 'HP Change from CR Change', free_companion: 'static_compression',
      promo: 'Use the free Static Compression Ratio calculator to see where you stand. Premium’s HP Change from CR Change shows exactly how much power a compression bump is worth.' },
    { id: 'hp_from_specs', name: 'HP from CID/CR/RPM/VE', free_companion: 'hp_from_torque',
      promo: 'Use the free HP from Torque calculator for a quick estimate. Premium’s HP from CID/CR/RPM/VE builds the complete spec-based horsepower picture.' },
    { id: 'torque_converter', name: 'Torque Converter Stall Speed', free_companion: 'converter_slip',
      promo: 'Use the free Converter Slip % calculator to establish the baseline. Premium’s Torque Converter Stall Speed analyzes the complete stall-speed tuning problem.' },
    { id: 'incremental_et', name: 'Incremental ET Analyzer (60/330/660/1000/1320)', free_companion: 'et_mph_prediction',
      promo: 'Use the free ET & MPH Prediction calculator for a single-point estimate. Premium’s Incremental ET Analyzer breaks down the complete 60/330/660/1000/1320 split-time picture.' },
    { id: 'sim_curve_editor', name: 'Power / Torque Curve', free_companion: 'sim_weight_transfer',
      promo: 'Use the free Weight Transfer and Braking simulators to get a feel for vehicle dynamics. Premium unlocks the complete simulator suite — Power/Torque Curve, Acceleration, Cornering, Top Speed and Dragstrip — for the full build simulation.' },
    { id: 'sim_acceleration', name: 'Simulator — Acceleration', free_companion: 'sim_weight_transfer',
      promo: 'Use the free Weight Transfer and Braking simulators to get a feel for vehicle dynamics. Premium unlocks the complete simulator suite for the full build simulation.' },
    { id: 'sim_cornering', name: 'Simulator — Cornering', free_companion: 'sim_weight_transfer',
      promo: 'Use the free Weight Transfer and Braking simulators to get a feel for vehicle dynamics. Premium unlocks the complete simulator suite for the full build simulation.' },
    { id: 'sim_top_speed', name: 'Simulator — Top Speed', free_companion: 'sim_weight_transfer',
      promo: 'Use the free Weight Transfer and Braking simulators to get a feel for vehicle dynamics. Premium unlocks the complete simulator suite for the full build simulation.' },
    { id: 'sim_dragstrip', name: 'Simulator — Dragstrip', free_companion: 'sim_weight_transfer',
      promo: 'Use the free Weight Transfer and Braking simulators to get a feel for vehicle dynamics. Premium unlocks the complete simulator suite for the full build simulation.' },
    { id: 'intake_port_cfm', name: 'Intake Port CFM', free_companion: 'cfm_velocity_csa',
      promo: 'Use the free CFM ↔ Velocity ↔ CSA calculator to establish the baseline relationship. Premium’s Intake Port CFM analyzes the complete intake-side flow picture.' },
    { id: 'exhaust_port_cfm', name: 'Exhaust Port CFM', free_companion: 'cfm_velocity_csa',
      promo: 'Use the free CFM ↔ Velocity ↔ CSA calculator to establish the baseline relationship. Premium’s Exhaust Port CFM analyzes the complete exhaust-side flow picture.' },
    { id: 'head_flow_curve', name: 'Cylinder Head Flow Curve', free_companion: 'cfm_velocity_csa',
      promo: 'Use the free single-point flow calculators to check individual numbers. Premium’s Cylinder Head Flow Curve builds the complete lift-vs-flow curve with charting — the full engineering problem, not just one point.' },
    { id: 'brake_energy', name: 'Brake Energy', free_companion: 'brake_torque',
      promo: 'Use the free Brake Torque calculator to establish the baseline. Premium’s Brake Energy analyzes the complete thermal workflow alongside Brake Rotor Temp Rise and Brake Heat per Stop.' },
    { id: 'brake_fade_energy', name: 'Brake Heat per Stop', free_companion: 'brake_torque',
      promo: 'Use the free Brake Torque calculator to establish the baseline. Premium’s Brake Heat per Stop completes the thermal workflow alongside Brake Energy and Brake Rotor Temp Rise.' },

    /* ---- Premium Batch 1 — Engine / Bottom End (2026-10-07) ----
       Net-new Premium engineering calculators with no Free counterpart: no existing Free
       calculator covers piston kinematics, reciprocating balance, bobweight, or bearing
       PV/surface-speed/clearance-flow analysis, so there is no Free calculation to protect
       here and free_companion is intentionally omitted (see premium-calculator-gating.js —
       promo displays without a companion link when free_companion is absent). */
    { id: 'piston_acceleration', name: 'Piston Acceleration',
      promo: 'Gearhead Labs Premium unlocks Piston Acceleration — full crank-slider kinematics at any crank angle, the foundation for inertial loading, balance, and bearing analysis.' },
    { id: 'piston_inertial_force', name: 'Reciprocating Inertial Force',
      promo: 'Gearhead Labs Premium unlocks Reciprocating Inertial Force — the actual shaking load your rod and crank see at speed, independent of cylinder pressure.' },
    { id: 'connecting_rod_angularity', name: 'Connecting Rod Angularity',
      promo: 'Gearhead Labs Premium unlocks Connecting Rod Angularity — the max rod angle and thrust-side loading behind every rod-ratio decision.' },
    { id: 'primary_secondary_balance_force', name: 'Primary & Secondary Balance Force',
      promo: 'Gearhead Labs Premium unlocks Primary & Secondary Balance Force — the harmonic breakdown behind inline-4 secondary shake and balance-shaft design.' },
    { id: 'engine_bobweight', name: 'Engine Bobweight',
      promo: 'Gearhead Labs Premium unlocks Engine Bobweight — the exact combined mass your balancer needs for a correct crank balance job.' },
    { id: 'crankshaft_counterweight_requirement', name: 'Crankshaft Counterweight Requirement',
      promo: 'Gearhead Labs Premium unlocks Crankshaft Counterweight Requirement — turns a bobweight into the counterweight mass needed to offset it.' },
    { id: 'rod_bearing_pv', name: 'Rod Bearing PV',
      promo: 'Gearhead Labs Premium unlocks Rod Bearing PV — a pressure-velocity screening check against your bearing’s rated limit before you spin it up.' },
    { id: 'main_bearing_load', name: 'Main Bearing Load (Screening Estimate)',
      promo: 'Gearhead Labs Premium unlocks Main Bearing Load — a combined gas-and-centrifugal screening estimate for main bearing loading.' },
    { id: 'bearing_surface_speed', name: 'Bearing Journal Surface Speed',
      promo: 'Gearhead Labs Premium unlocks Bearing Journal Surface Speed — the velocity term every bearing PV and oil-film check depends on.' },
    { id: 'oil_clearance_flow', name: 'Idealized Oil Clearance Flow',
      promo: 'Gearhead Labs Premium unlocks Idealized Oil Clearance Flow — a first-principles estimate of oil flow through a bearing’s running clearance.' },

    /* ---- Premium Batch 2 — Valvetrain (2026-10-07) ----
       Net-new Premium engineering calculators with no Free counterpart: the existing Free
       camshaft calculators (Duration, IVC, Exhaust Valve Events, LSA, etc.) compute timing
       events, and Valve Lift (Rocker) computes static lift — none of them differentiate the
       lift curve for dynamic velocity/acceleration or integrate it into a time-area figure,
       so there is no Free calculation to protect here and free_companion is intentionally
       omitted (see premium-calculator-gating.js — promo displays without a companion link
       when free_companion is absent). */
    { id: 'valve_motion_velocity', name: 'Valve Motion Velocity',
      promo: 'Gearhead Labs Premium unlocks Valve Motion Velocity — how fast the valve is actually moving at any point in the lift event, not just how far it opens.' },
    { id: 'valve_acceleration', name: 'Valve Acceleration',
      promo: 'Gearhead Labs Premium unlocks Valve Acceleration — the inertial loading your valvetrain and springs must control through the lift event.' },
    { id: 'cam_motion_profile', name: 'Cam Motion Profile Analyzer',
      promo: 'Gearhead Labs Premium unlocks the Cam Motion Profile Analyzer — lift, velocity, and acceleration across the whole valve event in one table.' },
    { id: 'cam_area_time_area', name: 'Cam Area / Time-Area',
      promo: 'Gearhead Labs Premium unlocks Cam Area / Time-Area — a true curtain-area time-area breathing index integrated across the full cam event.' },

    /* ---- Premium Batch 3 — Airflow / Cylinder Head (2026-10-07) ----
       Net-new Premium engineering calculators with no Free counterpart: the existing Free
       Required Port CSA, CFM <-> Velocity <-> CSA and Airflow -> Power Estimate calculators
       each stop at CFM, area or velocity -- none of them carries a target flow through to a
       throat diameter or an HP ceiling, so there is no Free calculation to protect here and
       free_companion is intentionally omitted (see premium-calculator-gating.js -- promo
       displays without a companion link when free_companion is absent). */
    { id: 'intake_throat_diameter_sizing', name: 'Intake Throat Diameter Sizing',
      promo: 'Gearhead Labs Premium unlocks Intake Throat Diameter Sizing — turns a target CFM and velocity straight into an actual throat diameter to size or machine to.' },
    { id: 'exhaust_throat_diameter_sizing', name: 'Exhaust Throat Diameter Sizing',
      promo: 'Gearhead Labs Premium unlocks Exhaust Throat Diameter Sizing — the exhaust-side sizing target, defaulted to the higher velocity exhaust ports are conventionally run at.' },
    { id: 'port_area_hp_estimator', name: 'Port/Throat Area → HP Estimator',
      promo: 'Gearhead Labs Premium unlocks the Port/Throat Area → HP Estimator — find out whether your heads can flow enough to support your power target before you buy them.' },

    /* ---- Premium Batch 4 — Forced Induction (2026-10-07) ----
       Net-new Premium engineering calculator with no Free counterpart: the existing Free
       Turbocharger Airflow and Compressor PR / Outlet Temp calculators work in actual,
       measured units -- none of them corrects a measured flow and shaft speed onto the
       standard SAE referred basis a compressor map is actually plotted in, so there is no
       Free calculation to protect here and free_companion is intentionally omitted (see
       premium-calculator-gating.js -- promo displays without a companion link when
       free_companion is absent). */
    { id: 'corrected_compressor_flow_speed', name: 'Corrected Compressor Mass Flow & Speed',
      promo: 'Gearhead Labs Premium unlocks Corrected Compressor Mass Flow & Speed — converts a measured flow and shaft speed to the SAE-corrected values your compressor map is actually plotted in, and stages them straight into the Turbo Compressor Map Builder.' },

    /* ---- Premium Batch 5 — Fuel/Ignition + Electrical Fundamentals (2026-10-07) ----
       Net-new Premium engineering calculators with no Free counterpart: no existing Free
       calculator models ignition coil dwell/charging, spark discharge duration, a
       user-supplied mechanical timing curve, or any AC/transient circuit-theory relationship
       (RC/RL time constants, reactance, impedance, power factor), so there is no Free
       calculation to protect here and free_companion is intentionally omitted (see
       premium-calculator-gating.js -- promo displays without a companion link when
       free_companion is absent). */
    { id: 'coil_dwell_spark_energy', name: 'Coil Dwell & Spark Energy',
      promo: 'Gearhead Labs Premium unlocks Coil Dwell & Spark Energy — models ignition coil primary charging as a standard RL circuit, showing stored spark energy at your actual dwell time.' },
    { id: 'total_timing_helper', name: 'Total Timing vs RPM/Load Helper',
      promo: 'Gearhead Labs Premium unlocks the Total Timing vs RPM/Load Helper — interpolates total ignition timing from your own base-timing and mechanical-advance curve points.' },
    { id: 'spark_duration', name: 'Spark Duration',
      promo: 'Gearhead Labs Premium unlocks Spark Duration — the discharge-side half of the ignition event, completing the picture alongside Coil Dwell & Spark Energy.' },
    { id: 'rc_time_constant', name: 'RC Time Constant',
      promo: 'Gearhead Labs Premium unlocks the RC Time Constant calculator — a foundational circuit-theory tool for sensor filters, debounce circuits, and signal conditioning.' },
    { id: 'rl_time_constant', name: 'RL Time Constant',
      promo: 'Gearhead Labs Premium unlocks the RL Time Constant calculator — the same relationship behind ignition coil charging, generalized to any solenoid, relay, or field winding.' },
    { id: 'inductive_reactance', name: 'Inductive Reactance',
      promo: 'Gearhead Labs Premium unlocks Inductive Reactance — the AC opposition an inductor presents to current flow, feeding directly into Impedance and AC Power Factor.' },
    { id: 'capacitive_reactance', name: 'Capacitive Reactance',
      promo: 'Gearhead Labs Premium unlocks Capacitive Reactance — the AC opposition a capacitor presents to current flow, feeding directly into Impedance and AC Power Factor.' },
    { id: 'impedance', name: 'Impedance (RLC Combination)',
      promo: 'Gearhead Labs Premium unlocks Impedance — combines resistance and net reactance into total AC impedance and phase angle for a complete RLC circuit picture.' },
    { id: 'ac_power_factor', name: 'AC Power Factor',
      promo: 'Gearhead Labs Premium unlocks AC Power Factor — the real-power fraction behind alternator/stator loading and AC accessory circuit analysis.' },

    /* ---- Premium Batch 6 — Cooling/Thermal + Hydraulics (2026-10-07) ----
       20 net-new Premium calculators, no free_companion on any of them -- same rule as every
       prior batch (see catalog/check-catalog.js and catalog/build-catalog.js: the migrated/expansion
       split, and the "N of 143 built / remaining" count, are both derived purely from free_companion
       presence, so an expansion entry naming one would silently misclassify itself as one of the
       original 21 migrated calculators and corrupt the approved-BUILD-list progress count).
       Several of these DO have an identified "Partial" overlap with an existing Free calculator per
       the Phase 1 reconciliation -- a genuinely simpler/different-question Free sibling, not a
       duplicate -- and each such promo line below names that Free calculator by hand in prose
       ("...beyond the Free X calculator") so the cross-promotion still reaches the user; it is just
       not the structural free_companion field, which stays reserved for the 2026-10-06 migration.
       See docs/PREMIUM-CATALOG.md Batch 6 section for the full disposition of each item, including
       the Convection Heat Transfer vs. existing generic Heat Transfer redundancy check required by
       the reconciliation doc before this batch was coded. */
    { id: 'cooling_boil_point', name: 'Cooling System Pressure & Boil Point',
      promo: 'Gearhead Labs Premium unlocks Cooling System Pressure & Boil Point — see your coolant mixture’s boiling point at your actual radiator cap rating, not just at sea-level atmospheric.' },
    { id: 'fan_cfm_requirement', name: 'Electric Fan CFM Requirement',
      promo: 'Gearhead Labs Premium unlocks Electric Fan CFM Requirement — size an electric fan from your actual required heat rejection instead of guessing at a CFM rating.' },
    { id: 'intercooler_core_sizing', name: 'Intercooler Core Sizing',
      promo: 'Gearhead Labs Premium unlocks Intercooler Core Sizing — go beyond the Free Intercooler Efficiency calculator’s check to the actual core heat-transfer surface area your setup requires.' },
    { id: 'oil_cooler_sizing', name: 'Oil Cooler Sizing',
      promo: 'Gearhead Labs Premium unlocks Oil Cooler Sizing — the same heat-exchanger sizing method as Radiator/Intercooler Core Sizing, tuned for oil-to-air coolers.' },
    { id: 'trans_cooler_sizing', name: 'Transmission Cooler Sizing',
      promo: 'Gearhead Labs Premium unlocks Transmission Cooler Sizing — size an ATF cooler from your actual heat-rejection target instead of a generic cooler-by-horsepower chart.' },
    { id: 'radiator_airflow_vs_speed', name: 'Radiator Airflow vs Vehicle Speed',
      promo: 'Gearhead Labs Premium unlocks Radiator Airflow vs Vehicle Speed — models how ram air takes over from fan airflow as road speed increases, and where the crossover point is.' },
    { id: 'thermal_resistance_network', name: 'Thermal Resistance Network',
      promo: 'Gearhead Labs Premium unlocks the Thermal Resistance Network analyzer — chains conduction and convection resistance in series for a complete heat-shield or wall heat-loss picture, beyond the Free single-mode Heat Transfer calculator.' },
    { id: 'conduction_heat_transfer', name: 'Conduction Heat Transfer',
      promo: 'Gearhead Labs Premium unlocks Conduction Heat Transfer — Fourier’s Law for heat flow through a solid material, complementing the Free (convective) Heat Transfer calculator.' },
    { id: 'convection_heat_transfer', name: 'Convection Heat Transfer',
      promo: 'Gearhead Labs Premium unlocks Convection Heat Transfer — derives the convective coefficient itself from flow conditions (Dittus-Boelter), instead of requiring it as a raw input like the Free Heat Transfer calculator.' },
    { id: 'radiation_heat_transfer', name: 'Radiation Heat Transfer',
      promo: 'Gearhead Labs Premium unlocks Radiation Heat Transfer — the Stefan-Boltzmann fourth-power relationship for hot components like headers and turbo housings, a mode the Free Heat Transfer calculator doesn’t cover.' },
    { id: 'fan_static_pressure', name: 'Fan Static Pressure Requirement',
      promo: 'Gearhead Labs Premium unlocks Fan Static Pressure Requirement — the pressure a fan must develop to push its required CFM through your core’s actual flow resistance.' },
    { id: 'fan_shroud_effectiveness', name: 'Fan Shroud Effectiveness',
      promo: 'Gearhead Labs Premium unlocks Fan Shroud Effectiveness — checks fan-to-core coverage geometry, a different question from the Free Heat Exchanger Effectiveness calculator’s actual-vs-maximum heat transfer.' },
    { id: 'radiator_core_sizing', name: 'Radiator Core Sizing',
      promo: 'Gearhead Labs Premium unlocks Radiator Core Sizing — solves the sizing problem the Free Radiator Heat Rejection calculator doesn’t: how much core area you actually need.' },
    { id: 'reynolds_number', name: 'Reynolds Number',
      promo: 'Gearhead Labs Premium unlocks the Reynolds Number calculator — classify flow as laminar, transitional, or turbulent in any coolant, oil, fuel, or hydraulic line.' },
    { id: 'bernoulli_equation', name: 'Bernoulli Equation',
      promo: 'Gearhead Labs Premium unlocks the Bernoulli Equation calculator — solve for pressure change across a fluid-line transition in elevation, diameter, or velocity.' },
    { id: 'pipe_pressure_drop', name: 'Pipe/Hose Pressure Drop',
      promo: 'Gearhead Labs Premium unlocks Pipe/Hose Pressure Drop — a real Darcy-Weisbach flow-physics model for any line, generalizing the Free Intercooler Pressure Drop’s simple inlet-minus-outlet subtraction.' },
    { id: 'hydraulic_flow_coefficient', name: 'Flow Coefficient (Cv)',
      promo: 'Gearhead Labs Premium unlocks the hydraulic Flow Coefficient (Cv) — the general liquid-valve Cv rating, alongside the Free engine-valve-specific Flow Coefficient calculator.' },
    { id: 'npsh_available', name: 'NPSH Available',
      promo: 'Gearhead Labs Premium unlocks NPSH Available — the standard pump-cavitation design metric for fuel, oil, coolant, or power-steering pump systems.' },
    { id: 'npsh_safety_margin', name: 'NPSH Safety Margin',
      promo: 'Gearhead Labs Premium unlocks the NPSH Safety Margin analyzer — compares NPSH Available against a pump’s rated NPSH Required with a safety-margin classification.' },
    { id: 'pump_power_requirement', name: 'Pump Power Requirement',
      promo: 'Gearhead Labs Premium unlocks Pump Power Requirement — the standard hydraulic pump-power formula for any automotive hydraulic pump.' },

    /* ---- Premium Batch 7 — Drivetrain / Transmission (2026-10-07) ----
       12 net-new Premium calculators, no free_companion on any of them -- same rule as every
       prior batch (see catalog/check-catalog.js and catalog/build-catalog.js: the migrated/expansion
       split, and the "N of 143 built / remaining" count, are both derived purely from free_companion
       presence). Several of these DO have a genuine overlap with an existing Free calculator -- a
       simpler/different-question Free sibling, not a duplicate -- and each such promo line below
       names that Free calculator by hand in prose, the same cross-promotion pattern used since
       Batch 6. Gearbox Efficiency by Gear is the exceptions doc's own resolution for that item: it
       runs the existing Free Gearbox Efficiency calculator's identical formula once per gear
       position instead of once for the whole box. See docs/PREMIUM-CATALOG.md Batch 7 section for
       the full per-calculator disposition. */
    { id: 'optimal_gear_ratio_set', name: 'Optimal Gear Ratio Set',
      promo: 'Gearhead Labs Premium unlocks Optimal Gear Ratio Set — designs a complete geometric-progression gear set between 1st and top gear, so every upshift drops the engine the same percentage down the power curve.' },
    { id: 'lsd_bias_lock_effect', name: 'Limited-Slip Bias/Lock % Effect',
      promo: 'Gearhead Labs Premium unlocks the Limited-Slip Bias/Lock % Effect calculator — model exactly how a clutch-type or Torsen-style LSD splits torque once a wheel loses traction, from its rated Torque Bias Ratio.' },
    { id: 'final_drive_selector', name: 'Differential/Final Drive Selector',
      promo: 'Gearhead Labs Premium unlocks the Differential/Final Drive Selector — goes beyond the Free Final Drive Ratio calculator’s single check to recommend the nearest commonly-manufactured axle ratio for a target cruising RPM.' },
    { id: 'planetary_gearset_ratio', name: 'Planetary Gearset Ratio',
      promo: 'Gearhead Labs Premium unlocks Planetary Gearset Ratio — standard epicyclic gearset kinematics for the ring-fixed and sun-fixed configurations behind automatic-transmission and transfer-case planetary stages.' },
    { id: 'bearing_preload', name: 'Bearing Preload Calculator',
      promo: 'Gearhead Labs Premium unlocks the Bearing Preload Calculator — the same torque-to-clamp-force method as the Free Bolt Torque Spec calculator, applied to a preload/spindle nut instead of a structural bolt.' },
    { id: 'shaft_angular_deflection', name: 'Shaft Angular Deflection under Torque',
      promo: 'Gearhead Labs Premium unlocks Shaft Angular Deflection under Torque — complements the Free Torsional Stress calculator by reporting the actual twist angle a shaft sees under load, not just the stress.' },
    { id: 'driveshaft_diameter_sizing', name: 'Driveshaft Diameter Sizing',
      promo: 'Gearhead Labs Premium unlocks Driveshaft Diameter Sizing — the strength-based sizing question the Free Driveshaft Critical Speed calculator doesn’t answer: the minimum diameter a solid shaft needs for a given torque and allowable stress.' },
    { id: 'driveshaft_torque_capacity', name: 'Driveshaft Torque Capacity',
      promo: 'Gearhead Labs Premium unlocks Driveshaft Torque Capacity — the forward direction of Driveshaft Diameter Sizing’s torsion equation: the maximum torque an actual shaft or tube can carry.' },
    { id: 'axle_shaft_torque_capacity', name: 'Axle Shaft Torque Capacity',
      promo: 'Gearhead Labs Premium unlocks Axle Shaft Torque Capacity — the same shaft-torsion strength limit as Driveshaft Torque Capacity, framed the way axle specs are quoted: yield torque and safe working torque after a safety factor.' },
    { id: 'gear_tooth_bending_stress', name: 'Gear Tooth Bending Stress',
      promo: 'Gearhead Labs Premium unlocks Gear Tooth Bending Stress — the classic Lewis equation screening check for gear-tooth root bending, alongside the Free general Bending Stress calculator.' },
    { id: 'gear_tooth_contact_stress', name: 'Gear Tooth Contact Stress',
      promo: 'Gearhead Labs Premium unlocks Gear Tooth Contact Stress — a simplified AGMA/Hertzian contact (pitting) stress screening check, the companion failure mode to Gear Tooth Bending Stress.' },
    { id: 'gearbox_efficiency_by_gear', name: 'Gearbox Efficiency by Gear',
      promo: 'Gearhead Labs Premium unlocks Gearbox Efficiency by Gear — runs the Free Gearbox Efficiency calculator’s own formula once per gear position, since different gears engage different numbers of gear meshes.' },

    /* ---- Premium Batch 8 — Chassis / Suspension (2026-10-07) ----
       8 net-new Premium calculators under the UNIVERSAL / VEHICLE DYNAMICS category, no
       free_companion on any of them. All eight generalize, reverse-solve, or add a second
       dimension to an existing single-purpose Free calculator (Roll Stiffness, Circle Track
       Sway Bar, Damping Ratio, Wheel Rate from Spring Rate, Anti-Squat %, Bump Steer Rate) --
       see docs/PREMIUM-CATALOG.md Batch 8 section for the full per-calculator disposition,
       including the Roll Couple Distribution item the exceptions doc promoted back to its own
       standalone build rather than folding it into Roll Stiffness. */
    { id: 'roll_stiffness_distribution', name: 'Front/Rear Roll Stiffness Distribution',
      promo: 'Gearhead Labs Premium unlocks Front/Rear Roll Stiffness Distribution — runs the Free Roll Stiffness formula for both axles in one pass, feeding straight into Roll Couple Distribution for the front/rear balance tuners actually act on.' },
    { id: 'anti_roll_bar_wheel_rate', name: 'Anti-Roll Bar Wheel Rate',
      promo: 'Gearhead Labs Premium unlocks Anti-Roll Bar Wheel Rate — the general torsion-bar sizing formula behind the Free Circle Track Sway Bar calculator, with an editable shear modulus and the bar’s actual wheel-rate effect via the motion ratio.' },
    { id: 'damping_coefficient_from_ratio', name: 'Damping Coefficient from Target Ratio',
      promo: 'Gearhead Labs Premium unlocks Damping Coefficient from Target Ratio — reverse-solves the Free Damping Ratio relationship from physical wheel rate and corner weight, giving the actual shock valving spec instead of requiring it as an input.' },
    { id: 'damper_velocity_from_wheel_travel', name: 'Damper Velocity from Wheel Travel',
      promo: 'Gearhead Labs Premium unlocks Damper Velocity from Wheel Travel — converts a wheel-travel event into the shaft velocity a damper dyno plot is actually indexed against.' },
    { id: 'bump_stop_rate', name: 'Bump Stop Rate',
      promo: 'Gearhead Labs Premium unlocks Bump Stop Rate — turns a bump stop’s force-at-compression spec into a linear rate and combines it with the existing wheel rate, springs-in-parallel style.' },
    { id: 'anti_squat_from_link_coordinates', name: 'Anti-Squat from Link Coordinates',
      promo: 'Gearhead Labs Premium unlocks Anti-Squat from Link Coordinates — builds the Instant Center Height that the Free Anti-Squat % calculator takes as a direct input, from actual suspension link geometry.' },
    { id: 'bump_steer_curve', name: 'Bump Steer Curve',
      promo: 'Gearhead Labs Premium unlocks the Bump Steer Curve — a five-checkpoint version of the Free Bump Steer Rate calculator that reveals whether the toe curve is linear or progressive across the full stroke.' },
    { id: 'roll_couple_distribution', name: 'Roll Couple Distribution',
      promo: 'Gearhead Labs Premium unlocks Roll Couple Distribution — converts front and rear roll stiffness into the front/rear percentage split chassis tuners move when they shift roll couple forward or rearward.' },

    /* ---- Batch 9: Brakes / Tires / Vehicle Dynamics (14 calculators) ----
       Physical rotor/duct/fluid sizing and thermal-cycle tools alongside the existing
       Rotor Heat/Temperature-Rise and Energy-per-Stop Free calculators (Brake Fade
       Prediction is the exceptions doc's own promoted "cumulative multi-stop thermal
       prediction" build, distinct from the single-stop energy bookkeeping those perform);
       and a Tires/Vehicle-Dynamics family generalizing or adding a missing axis/force
       coupling to existing single-purpose Free tire and weight-transfer calculators
       (Combined Slip and Load Transfer Distribution are the exceptions doc's own
       promoted builds). */
    { id: 'brake_rotor_sizing', name: 'Brake Rotor Sizing',
      promo: 'Gearhead Labs Premium unlocks Brake Rotor Sizing — the physical effective-radius and minimum-diameter a rotor needs to hit a target torque at a given clamp force, distinct from the existing thermal Rotor Heat/Temperature-Rise calculators.' },
    { id: 'brake_fluid_boiling_margin', name: 'Brake Fluid Boiling Margin',
      promo: 'Gearhead Labs Premium unlocks Brake Fluid Boiling Margin — how much headroom is left between your fluid’s own boiling-point spec and its estimated temperature, with no existing calculator for this today.' },
    { id: 'brake_duct_cfm', name: 'Brake Duct CFM',
      promo: 'Gearhead Labs Premium unlocks Brake Duct CFM — the same sensible-heat airflow formula behind the Free Electric Fan CFM Requirement calculator, sized for a brake cooling duct’s heat-rejection target instead of a radiator’s.' },
    { id: 'rotor_cooling_rate', name: 'Rotor Cooling Rate',
      promo: 'Gearhead Labs Premium unlocks Rotor Cooling Rate — a Newton’s-law cooling-down model between stops, the other half of the existing Rotor Heat/Temperature-Rise calculators’ heating-up event.' },
    { id: 'brake_fade_prediction', name: 'Brake Fade Prediction',
      promo: 'Gearhead Labs Premium unlocks Brake Fade Prediction — steps a full braking session stop-by-stop with cooling between stops against your pad’s fade-onset spec, well beyond the existing Energy per Stop calculator’s single-number average.' },
    { id: 'tire_contact_patch', name: 'Tire Contact Patch Pressure & Area',
      promo: 'Gearhead Labs Premium unlocks Tire Contact Patch Pressure & Area — the standard load-over-pressure footprint estimate, with no existing contact-patch calculator today.' },
    { id: 'tire_deflection', name: 'Tire Deflection',
      promo: 'Gearhead Labs Premium unlocks Tire Deflection — the straightforward load/spring-rate relationship for vertical tire compliance, the reverse direction of Tire Vertical Stiffness.' },
    { id: 'tire_vertical_stiffness', name: 'Tire Vertical Stiffness',
      promo: 'Gearhead Labs Premium unlocks Tire Vertical Stiffness — the vertical (ride) spring-rate axis, distinct from the Free Cornering Stiffness calculator’s lateral axis.' },
    { id: 'tire_slip_ratio', name: 'Tire Slip Ratio',
      promo: 'Gearhead Labs Premium unlocks Tire Slip Ratio — the standard SAE longitudinal slip percentage, a distinct quantity from the Free Slip Angle calculator’s lateral angle.' },
    { id: 'tire_rolling_resistance', name: 'Tire Rolling Resistance',
      promo: 'Gearhead Labs Premium unlocks Tire Rolling Resistance — the universal, non-towing version of the Free Towing Rolling Resistance calculator’s same physics.' },
    { id: 'tire_heat_generation', name: 'Tire Heat Generation',
      promo: 'Gearhead Labs Premium unlocks Tire Heat Generation — carries rolling-resistance power forward into accumulated heat energy and an adiabatic temperature-rise estimate, beyond Tire Rolling Resistance’s force/power alone.' },
    { id: 'yaw_inertia_estimate', name: 'Yaw Inertia Estimate',
      promo: 'Gearhead Labs Premium unlocks Yaw Inertia Estimate — a rotational mass property (moment of inertia) distinct from the Free Yaw Moment calculator’s force-times-lever-arm moment.' },
    { id: 'combined_slip', name: 'Combined Slip',
      promo: 'Gearhead Labs Premium unlocks Combined Slip — the slip-kinematics analog of the Free Friction Circle, showing how simultaneous braking/accelerating and cornering slip reduce each other’s available tire force.' },
    { id: 'load_transfer_distribution', name: 'Load Transfer Distribution',
      promo: 'Gearhead Labs Premium unlocks Load Transfer Distribution — combines the Free Longitudinal and Lateral Load Transfer formulas into all four corners at once for a real combined maneuver like trail-braking.' },

    /* ---- Batch 10: Aerodynamics (9 calculators) ----
       Reverse-solve siblings of the Free Aerodynamic Drag Force / Lift calculators (Drag Coefficient,
       Lift Coefficient, CdA from Coast-Down Data), a frontal-area estimator, and the wing and underbody
       geometry the Free aero tools do not cover (Wing Aspect Ratio, Wing Center of Pressure, Ground
       Effect Estimate, Drag / Downforce Tradeoff, Diffuser Angle / Expansion). No free_companion on any
       entry (see the Batch 6 note above on how the catalog classifies migrated vs expansion). */
    { id: 'cda_from_coast_down', name: 'CdA from Coast-Down Data',
      promo: 'Gearhead Labs Premium unlocks CdA from Coast-Down Data — turns a measured coast-down time between two speeds into your real drag area (CdA), the inverse of the Free Aerodynamic Drag Force calculator.' },
    { id: 'frontal_area_from_dimensions', name: 'Frontal Area from Dimensions',
      promo: 'Gearhead Labs Premium unlocks Frontal Area from Dimensions — a quick frontal-area estimate from width, height and an editable fill factor, ready to feed the drag and downforce calculators.' },
    { id: 'lift_coefficient', name: 'Lift Coefficient',
      promo: 'Gearhead Labs Premium unlocks Lift Coefficient — extracts CL from a measured lift or downforce force, the reverse of the Free Aerodynamic Lift calculator.' },
    { id: 'drag_coefficient', name: 'Drag Coefficient',
      promo: 'Gearhead Labs Premium unlocks Drag Coefficient — extracts Cd (and CdA) from a measured drag force, the reverse of the Free Aerodynamic Drag Force calculator.' },
    { id: 'wing_aspect_ratio', name: 'Wing Aspect Ratio',
      promo: 'Gearhead Labs Premium unlocks Wing Aspect Ratio — span, chord and planform area, plus the induced-drag coefficient that aspect ratio drives.' },
    { id: 'wing_center_of_pressure', name: 'Wing Center of Pressure',
      promo: 'Gearhead Labs Premium unlocks Wing Center of Pressure — where a wing’s resultant force acts along the chord, from the section’s CL and moment coefficient.' },
    { id: 'ground_effect_estimate', name: 'Ground Effect Estimate',
      promo: 'Gearhead Labs Premium unlocks Ground Effect Estimate — an idealized underbody-venturi downforce estimate from the inlet and throat gaps, clearly labeled as an upper bound.' },
    { id: 'drag_downforce_tradeoff', name: 'Drag / Downforce Tradeoff',
      promo: 'Gearhead Labs Premium unlocks Drag / Downforce Tradeoff — compares two aero setups for downforce gained, drag and horsepower paid, and the grip it could buy.' },
    { id: 'diffuser_angle_expansion', name: 'Diffuser Angle / Expansion',
      promo: 'Gearhead Labs Premium unlocks Diffuser Angle / Expansion — ramp angle, area expansion ratio and ideal pressure recovery for an underbody diffuser.' },
    /* Batch 11a — Structure, Stress and Fatigue (2026-10-14) */
    { id: 'chassis_torsional_stiffness', name: 'Chassis/Frame Torsional Stiffness',
      promo: 'Gearhead Labs Premium unlocks Chassis/Frame Torsional Stiffness — twist angle and lb-ft per degree from a torsion-rig test.' },
    { id: 'press_fit_interference', name: 'Press-Fit/Interference Fit',
      promo: 'Gearhead Labs Premium unlocks Press-Fit/Interference Fit — Lamé contact pressure, hub and shaft stresses, and slip force and torque capacity.' },
    { id: 'recovery_strap_energy', name: 'Recovery Strap/Rope Energy',
      promo: 'Gearhead Labs Premium unlocks Recovery Strap/Rope Energy — stored energy, peak stretch and peak force against the strap rating.' },
    { id: 'key_keyway_torque_capacity', name: 'Key/Keyway Torque Capacity',
      promo: 'Gearhead Labs Premium unlocks Key/Keyway Torque Capacity — shear and bearing torque limits and the minimum key length.' },
    { id: 'euler_column_buckling', name: 'Euler Column Buckling',
      promo: 'Gearhead Labs Premium unlocks Euler Column Buckling — elastic critical load of a bar or tube with a slenderness check.' },
    { id: 'johnson_column_buckling', name: 'Johnson Column Buckling',
      promo: 'Gearhead Labs Premium unlocks Johnson Column Buckling — inelastic critical load, with the Euler/Johnson regime chosen and stated.' },
    { id: 'combined_axial_bending_stress', name: 'Combined Axial + Bending Stress',
      promo: 'Gearhead Labs Premium unlocks Combined Axial + Bending Stress — peak fiber stresses and the yield safety factor of a bar or tube.' },
    { id: 'von_mises_stress', name: 'Von Mises Stress',
      promo: 'Gearhead Labs Premium unlocks Von Mises Stress — distortion-energy equivalent stress with a Tresca comparison and safety factors.' },
    { id: 'principal_stress', name: 'Principal Stress',
      promo: 'Gearhead Labs Premium unlocks Principal Stress — principal stresses, maximum shear and the principal angle of a plane-stress state.' },
    { id: 'mohr_circle', name: "Mohr's Circle",
      promo: "Gearhead Labs Premium unlocks Mohr's Circle — the drawn circle and the stresses on any rotated plane." },
    { id: 'thin_wall_hoop_stress', name: 'Thin-Wall Hoop Stress',
      promo: 'Gearhead Labs Premium unlocks Thin-Wall Hoop Stress — pressure hoop stress with a thick-wall (Lamé) check and yield safety factor.' },
    { id: 'thin_wall_longitudinal_stress', name: 'Thin-Wall Longitudinal Stress',
      promo: 'Gearhead Labs Premium unlocks Thin-Wall Longitudinal Stress — closed-end axial stress and the combined von Mises check.' },
    { id: 'stress_concentration', name: 'Stress Concentration',
      promo: 'Gearhead Labs Premium unlocks Stress Concentration — peak notch stress from Kt and the fatigue factor Kf from notch sensitivity.' },
    { id: 'fatigue_goodman', name: 'Fatigue Goodman Analysis',
      promo: 'Gearhead Labs Premium unlocks Fatigue Goodman Analysis — alternating and mean stress, Goodman safety factor and first-cycle yield check.' },
    { id: 'fatigue_soderberg', name: 'Fatigue Soderberg Analysis',
      promo: 'Gearhead Labs Premium unlocks Fatigue Soderberg Analysis — the conservative yield-based fatigue line and safety factor.' },
    /* Batch 11b — Joints and Fabrication (2026-10-14) */
    { id: 'bolt_tensile_capacity', name: 'Bolt Tensile Capacity',
      promo: 'Gearhead Labs Premium unlocks Bolt Tensile Capacity — tensile stress area, proof and ultimate loads for UN or ISO metric threads.' },
    { id: 'bolt_shear_capacity', name: 'Bolt Shear Capacity',
      promo: 'Gearhead Labs Premium unlocks Bolt Shear Capacity — single or double shear through the shank or the threads.' },
    { id: 'thread_stripping_strength', name: 'Thread Stripping Strength',
      promo: 'Gearhead Labs Premium unlocks Thread Stripping Strength — FED-STD-H28 shear areas and the weakest link: bolt, bolt thread or nut thread.' },
    { id: 'thread_engagement_required', name: 'Thread Engagement Required',
      promo: 'Gearhead Labs Premium unlocks Thread Engagement Required — the engagement that makes the threads as strong as the bolt, with the J factor for softer parts.' },
    { id: 'bolt_preload_from_torque', name: 'Bolt Preload from Torque',
      promo: 'Gearhead Labs Premium unlocks Bolt Preload from Torque — clamp force, preload stress and percent of proof from a tightening torque.' },
    { id: 'joint_separation', name: 'Joint Separation',
      promo: 'Gearhead Labs Premium unlocks Joint Separation — bolt and clamp loads under an external load and the load that opens the joint.' },
    { id: 'weld_fillet_strength', name: 'Weld Fillet Strength',
      promo: 'Gearhead Labs Premium unlocks Weld Fillet Strength — throat, allowable stress and load of a fillet weld on the AWS / AISC basis.' },
    { id: 'weld_heat_input', name: 'Weld Heat Input',
      promo: 'Gearhead Labs Premium unlocks Weld Heat Input — arc energy and process heat input from voltage, current and travel speed.' },
    { id: 'drill_point_depth', name: 'Drill Point Depth',
      promo: 'Gearhead Labs Premium unlocks Drill Point Depth — the drill point length and the depth to the tip for any point angle.' },
    { id: 'blind_hole_depth', name: 'Blind Hole Depth',
      promo: 'Gearhead Labs Premium unlocks Blind Hole Depth — tapped depth, drill depth and point allowance for a blind tapped hole.' },
    { id: 'bend_k_factor', name: 'Bend K-Factor',
      promo: 'Gearhead Labs Premium unlocks Bend K-Factor — the neutral-axis K-factor measured from a test bend.' },
    { id: 'bend_deduction', name: 'Bend Deduction',
      promo: 'Gearhead Labs Premium unlocks Bend Deduction — outside setback, bend deduction and flat blank length.' },
    { id: 'minimum_bend_radius', name: 'Minimum Bend Radius',
      promo: 'Gearhead Labs Premium unlocks Minimum Bend Radius — a ductility-based estimate of the tightest bend, with its limits stated.' },
    /* Batch 11c — NVH and Machining (2026-10-14) */
    { id: 'bearing_defect_frequency', name: 'Bearing Defect Frequency',
      promo: 'Gearhead Labs Premium unlocks Bearing Defect Frequency — BPFO, BPFI, ball spin and cage frequencies from bearing geometry.' },
    { id: 'gear_mesh_frequency', name: 'Gear Mesh Frequency',
      promo: 'Gearhead Labs Premium unlocks Gear Mesh Frequency — mesh, shaft and hunting-tooth frequencies of a gear pair.' },
    { id: 'torsional_resonance_speed', name: 'Torsional Resonance Speed',
      promo: 'Gearhead Labs Premium unlocks Torsional Resonance Speed — the speed at which an excitation order meets a torsional natural frequency.' },
    { id: 'engine_mount_natural_frequency', name: 'Engine Mount Natural Frequency',
      promo: 'Gearhead Labs Premium unlocks Engine Mount Natural Frequency — the bounce frequency and static sag of a powertrain on its mounts.' },
    { id: 'isolation_efficiency', name: 'Isolation Efficiency',
      promo: 'Gearhead Labs Premium unlocks Isolation Efficiency — transmissibility and percent isolation of a mount at a given engine speed.' },
    { id: 'tool_deflection', name: 'Tool Deflection',
      promo: 'Gearhead Labs Premium unlocks Tool Deflection — tip deflection, stiffness and stress of a cutting tool as a cantilever.' },
    { id: 'cutting_force', name: 'Cutting Force',
      promo: 'Gearhead Labs Premium unlocks Cutting Force — turning force, cutting and spindle power and removal rate from the specific cutting force.' },
    { id: 'tool_life', name: 'Tool Life',
      promo: 'Gearhead Labs Premium unlocks Tool Life — Taylor tool life, the speed for a target life and the cost of running faster.' },
    { id: 'thread_cutting_speed', name: 'Thread Cutting Speed',
      promo: 'Gearhead Labs Premium unlocks Thread Cutting Speed — spindle speed, lead, carriage feed and pass time for UN or ISO threads.' },
    { id: 'port_timing_from_geometry', name: 'Port Timing from Measured Geometry',
      promo: 'Gearhead Labs Premium unlocks Port Timing from Measured Geometry — two-stroke port opening angles, durations and exhaust lead from measured port heights.' },
    { id: 'crankcase_compression_ratio', name: 'Crankcase Compression Ratio',
      promo: 'Gearhead Labs Premium unlocks Crankcase Compression Ratio — the primary compression ratio of a crankcase-scavenged two-stroke.' },
    { id: 'tuned_pipe_length', name: 'Tuned-Pipe Length',
      promo: 'Gearhead Labs Premium unlocks Tuned-Pipe Length — the effective expansion-chamber length for a tuning speed from exhaust duration and gas temperature.' },
    { id: 'scavenging_charging_efficiency', name: 'Scavenging / Charging Efficiency',
      promo: 'Gearhead Labs Premium unlocks Scavenging / Charging Efficiency — delivery ratio, charging efficiency and the ideal scavenging references for a two-stroke.' },
    { id: 'regen_braking_energy', name: 'Regenerative Braking Energy Recovery',
      promo: 'Gearhead Labs Premium unlocks Regenerative Braking Energy Recovery — energy back to the battery from a stop, with motor and battery limits and the friction-brake share.' },
    { id: 'battery_pack_heat_balance', name: 'Battery Pack Heat Balance',
      promo: 'Gearhead Labs Premium unlocks Battery Pack Heat Balance — pack heat, steady and transient temperature against the coolant, and the continuous current to a limit.' },
    { id: 'motor_thermal_limit', name: 'Motor Thermal Limit',
      promo: 'Gearhead Labs Premium unlocks Motor Thermal Limit — whether a motor operating point is continuous or time-limited, and the time to its winding limit.' },
    { id: 'inverter_thermal_load', name: 'Inverter Thermal Load',
      promo: 'Gearhead Labs Premium unlocks Inverter Thermal Load — inverter heat loss, coolant rise and heatsink temperature at an operating point.' },
    { id: 'dc_fast_charge_time', name: 'DC Fast-Charge Time',
      promo: 'Gearhead Labs Premium unlocks DC Fast-Charge Time — constant-current and constant-voltage taper charging time and energy, as an engineering estimate.' },
    { id: 'power_split_device_kinematics', name: 'Hybrid Power-Split Device Kinematics',
      promo: 'Gearhead Labs Premium unlocks Hybrid Power-Split Device Kinematics — MG1 speed, torque split and signed power flows of a Toyota-style power-split hybrid.' }
  ];
  const PREMIUM_CALC_SET = new Set(PREMIUM_CALCULATORS.map(c => c.id));
  /* read-only view: a Set itself cannot be frozen */
  const PREMIUM_CALC_IDS = Object.freeze({ has: id => PREMIUM_CALC_SET.has(id), get size() { return PREMIUM_CALC_SET.size; }, values: () => [...PREMIUM_CALC_SET] });

  /* ---------------------------------------------------------------- client RPCs (the complete approved set) */
  const RPC = {
    myEntitlement: 'pf_my_entitlement',
    repinTestSetupBaseline: 'gf_repin_test_setup_baseline',
    softDelete: {
      garages: 'df_soft_delete_garage',
      machines: 'df_soft_delete_machine',
      components: 'df_soft_delete_component',
      test_setups: 'gf_soft_delete_test_setup',
      saved_calculations: 'pf_soft_delete_saved_calculation',
      engineering_analyses: 'pf_soft_delete_engineering_analysis'
    }
  };

  /* ---------------------------------------------------------------- table contracts
     key:     the column a single row is addressed by
     select:  the explicit columns read (never '*'; never a column the client cannot see)
     insert / update: the ONLY columns a client may send (subsets of the database column grants)
     filters: the only columns list() may filter on
     order:   default ordering column
     Tables with empty insert and update are read-only here. Tables that are not listed
     (billing_customers, stripe_events, accounts, ...) are not reachable through the adapter at all. */
  const TABLES = {
    profiles: {
      key: 'account_id',
      select: ['account_id', 'display_name', 'avatar_url', 'location', 'experience_level', 'preferred_unit_system', 'created_at', 'updated_at'],
      insert: [],   // created by the sign-up trigger
      // favorite_machine_id is deliberately excluded: machine_details.is_primary is the single source of truth.
      update: ['display_name', 'avatar_url', 'location', 'experience_level', 'preferred_unit_system'],
      filters: [], order: null
    },
    garages: {
      key: 'id', select: ['id', 'name', 'created_at', 'updated_at'],
      insert: ['name'], update: ['name'], filters: [], order: 'created_at'
    },
    machines: {
      key: 'id', select: ['id', 'garage_id', 'name', 'machine_type', 'power_source', 'is_hypothetical', 'created_at', 'updated_at'],
      insert: ['garage_id', 'name', 'machine_type', 'power_source', 'is_hypothetical'],
      update: ['name', 'machine_type', 'power_source', 'is_hypothetical'],
      filters: ['garage_id'], order: 'created_at'
    },
    machine_details: {
      key: 'machine_id', select: ['machine_id', 'model_year', 'make', 'model', 'trim_level', 'nickname', 'notes', 'is_primary', 'created_at', 'updated_at'],
      insert: ['machine_id', 'model_year', 'make', 'model', 'trim_level', 'nickname', 'notes', 'is_primary'],
      update: ['model_year', 'make', 'model', 'trim_level', 'nickname', 'notes', 'is_primary'],
      filters: ['machine_id'], order: null
    },
    components: {
      key: 'id', select: ['id', 'machine_id', 'kind', 'parent_component_id', 'manufacturer', 'model', 'part_number', 'label', 'created_at', 'updated_at'],
      insert: ['machine_id', 'kind', 'parent_component_id', 'manufacturer', 'model', 'part_number', 'label'],
      update: ['kind', 'parent_component_id', 'manufacturer', 'model', 'part_number', 'label'],
      filters: ['machine_id', 'kind'], order: 'created_at'
    },
    test_setups: {
      key: 'id', select: ['id', 'machine_id', 'name', 'description', 'notes', 'baseline_pinned_at', 'created_at', 'updated_at'],
      insert: ['machine_id', 'name', 'description', 'notes'],
      update: ['name', 'description', 'notes'],
      filters: ['machine_id'], order: 'created_at'
    },
    saved_calculations: {
      key: 'id', select: ['id', 'calculation_id', 'machine_id', 'test_setup_id', 'title', 'notes', 'pinned', 'created_at', 'updated_at'],
      // No create: a saved calculation needs a calculation_records row, which only the trusted server path may
      // write (CALCULATION-FOUNDATION D1). There is no approved browser write path yet.
      insert: [],
      update: ['title', 'notes', 'pinned', 'machine_id', 'test_setup_id'],
      filters: ['machine_id', 'test_setup_id', 'pinned'], order: 'created_at'
    },
    engineering_analyses: {
      key: 'id',
      select: ['id', 'analyzer_id', 'analyzer_version', 'machine_id', 'test_setup_id', 'title', 'notes', 'inputs', 'inputs_unit_system',
        'result_snapshot', 'result_trust', 'created_at', 'updated_at'],
      insert: ['analyzer_id', 'analyzer_version', 'machine_id', 'test_setup_id', 'title', 'notes', 'inputs', 'inputs_unit_system', 'result_snapshot'],
      update: ['machine_id', 'test_setup_id', 'title', 'notes', 'inputs', 'inputs_unit_system', 'result_snapshot'],
      filters: ['machine_id', 'test_setup_id', 'analyzer_id'], order: 'created_at'
    },
    /* read-only */
    engineering_analyzers: {
      key: 'analyzer_id', select: ['analyzer_id', 'code', 'name', 'category', 'analyzer_version'], insert: [], update: [], filters: [], order: 'code'
    },
    calculation_records: {
      key: 'id', select: ['id', 'machine_id', 'calculator_id', 'canonical_id', 'engine_version', 'formula_version', 'result_state', 'inputs',
        'missing', 'warnings', 'outputs', 'created_at'],
      insert: [], update: [], filters: ['machine_id'], order: 'created_at'
    },
    value_records: {
      key: 'id', select: ['id', 'machine_id', 'component_id', 'canonical_field', 'numeric_value', 'option_value', 'unit', 'provenance', 'context',
        'source', 'calculation_id', 'supersedes_id', 'recorded_at'],
      insert: [], update: [], filters: ['machine_id', 'canonical_field'], order: 'recorded_at'
    },
    subscriptions: {
      key: 'stripe_subscription_id', select: ['stripe_subscription_id', 'status', 'current_period_start', 'current_period_end',
        'cancel_at_period_end', 'trial_end', 'canceled_at'],
      insert: [], update: [], filters: [], order: 'current_period_end'
    },
    entitlement_grants: {
      // every client-readable column except the operator note (0402 hides it) and internal references
      key: 'id', select: ['id', 'plan_key', 'source', 'starts_at', 'ends_at', 'revoked_at', 'created_at'],
      insert: [], update: [], filters: [], order: 'created_at'
    },
    plans: { key: 'plan_key', select: ['plan_key', 'name', 'is_paid', 'features', 'active'], insert: [], update: [], filters: [], order: 'plan_key' },
    plan_prices: {
      key: 'stripe_price_id', select: ['stripe_price_id', 'plan_key', 'billing_interval', 'currency', 'unit_amount', 'active'],
      insert: [], update: [], filters: [], order: 'unit_amount'
    }
  };
  Object.entries(RPC.softDelete).forEach(([t, fn]) => { TABLES[t].softDelete = fn; });
  Object.values(TABLES).forEach(t => { if (!t.softDelete) t.softDelete = null; });
  /* Never writable from the browser, whatever the contracts above say (checked at load). */
  const PROTECTED_TABLES = ['value_records', 'calculation_records', 'plans', 'plan_prices', 'billing_customers', 'subscriptions',
    'entitlement_grants', 'stripe_events'];
  PROTECTED_TABLES.forEach(t => { if (TABLES[t] && (TABLES[t].insert.length || TABLES[t].update.length)) throw new Error('GHP models: ' + t + ' must be read-only'); });
  Object.values(TABLES).forEach(t => { if ([...t.insert, ...t.update].some(c => SERVER_CONTROLLED.includes(c) || MARINE_COLUMNS.includes(c))) throw new Error('GHP models: server-controlled column in a whitelist'); });

  /* ---------------------------------------------------------------- validation rules (mirror the CHECK constraints) */
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const HTTPS_URL = /^https:\/\/[^\s<>"']+$/;
  const JSON_MAX_BYTES = 65536;
  const T = (opts = {}) => ({ type: 'text', ...opts });
  const R = {
    text: (min, max, extra) => T({ min, max, ...extra }),
    req: (min, max) => T({ min, max, required: true, notNull: true }),
    enumOf: (name, extra) => ({ type: 'enum', name, ...extra }),
    bool: { type: 'bool', notNull: true },
    uuid: (extra) => ({ type: 'uuid', ...extra }),
    json: (extra) => ({ type: 'json', ...extra })
  };
  const RULES = {
    profiles: {
      display_name: R.text(1, 80), avatar_url: { type: 'url', max: 500 }, location: R.text(1, 80),
      experience_level: R.enumOf('experience_level'), preferred_unit_system: R.enumOf('unit_system', { notNull: true })
    },
    garages: { name: R.text(1, null) },
    machines: {
      garage_id: R.uuid({ required: true, notNull: true }), name: R.req(1, null),
      machine_type: R.enumOf('machine_type', { required: true, notNull: true }), power_source: R.enumOf('power_source'), is_hypothetical: R.bool
    },
    machine_details: {
      machine_id: R.uuid({ required: true, notNull: true }), model_year: { type: 'int', min: 1886, max: 2100 },
      make: R.text(1, 60), model: R.text(1, 60), trim_level: R.text(1, 60), nickname: R.text(1, 60), notes: R.text(1, 2000, { multiline: true }),
      is_primary: R.bool
    },
    components: {
      machine_id: R.uuid({ required: true, notNull: true }), kind: R.enumOf('component_kind', { required: true, notNull: true }),
      parent_component_id: R.uuid(), manufacturer: R.text(1, null), model: R.text(1, null), part_number: R.text(1, null), label: R.text(1, null)
    },
    test_setups: {
      machine_id: R.uuid({ required: true, notNull: true }), name: R.req(1, null),
      description: R.text(1, null, { multiline: true }), notes: R.text(1, null, { multiline: true })
    },
    saved_calculations: {
      title: R.req(1, 120), notes: R.text(1, 2000, { multiline: true }), pinned: R.bool, machine_id: R.uuid(), test_setup_id: R.uuid()
    },
    engineering_analyses: {
      analyzer_id: { type: 'analyzer', required: true, notNull: true }, analyzer_version: R.req(1, null),
      machine_id: R.uuid(), test_setup_id: R.uuid(), title: R.req(1, 120), notes: R.text(1, 2000, { multiline: true }),
      inputs: R.json({ required: true, notNull: true }), inputs_unit_system: R.enumOf('unit_system', { required: true, notNull: true }),
      result_snapshot: R.json()
    }
  };

  Object.entries(TABLES).forEach(([t, c]) => { [...c.insert, ...c.update].forEach(col => { if (!(RULES[t] && RULES[t][col])) throw new Error('GHP models: no rule for ' + t + '.' + col); }); });

  /* ---------------------------------------------------------------- errors */
  class ValidationError extends Error {
    constructor(errors, code) {
      super(Object.values(errors || {})[0] || 'Invalid data');
      this.name = 'ValidationError'; this.errors = errors || {}; this.code = code || 'invalid'; this.kind = 'invalid';
    }
  }
  class GHPError extends Error {
    constructor(kind, message, extra = {}) {
      super(message);
      this.name = 'GHPError'; this.kind = kind;
      Object.assign(this, { code: null, status: null, retry: false, upgrade: false, noBackend: false, sessionExpired: false }, extra);
    }
  }
  const MESSAGES = {
    premium_garage: 'My Garage is part of Gearhead Labs Premium.',
    forbidden: 'That isn’t allowed for your account, or it requires Gearhead Labs Premium.',
    conflict: 'That already exists. Refresh and try again.',
    link_not_found: 'A linked item was not found. It may have been deleted.',
    invalid: 'One of the values isn’t valid.',
    immutable: 'That can’t be changed.',
    not_found: 'Not found. It may have been deleted, or it isn’t yours.',
    no_rows: 'No matching record.',
    not_provisioned: 'Accounts are not available yet.',
    session_expired: 'Your session has expired. Please sign in again.',
    session_ended: 'Your sign-in on this device ended. Please sign in again.',
    rate_limited: 'Too many sign-in emails have been sent in the last hour. Please wait a while, then try once more and open only the newest email.',
    network: 'Couldn’t reach Gearhead Labs. Check your connection and try again.',
    unknown: 'Something went wrong. Please try again.'
  };
  const NETWORK_TEXT = /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_network|timed? ?out/i;

  /* Map a Supabase/PostgREST/Auth error (or a thrown fetch error) to a GHPError the UI can act on.
     ctx.status: the HTTP status of the response, when known. */
  function mapError(err, ctx = {}) {
    if (err instanceof GHPError || err instanceof ValidationError) return err;
    const e = err || {}, code = e.code != null ? String(e.code) : '', status = ctx.status != null ? ctx.status : (e.status != null ? e.status : null);
    const text = [e.message, e.details, e.hint].filter(Boolean).join(' ');
    const make = (kind, extra) => new GHPError(kind, MESSAGES[kind], { code: code || null, status, cause: err, ...extra });
    // Code-specific mappings come first: PostgREST also answers 401 for permission errors of signed-out users.
    if (code === '42501') return /pf_garage_premium_/.test(text) ? make('premium_garage', { upgrade: true }) : make('forbidden');
    if (code === '23505') return make('conflict', { retry: true });
    if (code === '23503') return make('link_not_found');
    if (code === '23514' || code === '23502' || code === '22P02' || code === '22001' || code === '22004') return make('invalid');
    if (code === 'P0001') return make('immutable');
    if (code === 'P0002') return make('not_found');
    if (code === 'PGRST116') return make('no_rows');
    if (code === 'PGRST205' || code === '42P01' || code === 'PGRST202' || code === '42883') return make('not_provisioned', { noBackend: true });
    if (code === 'PGRST301' || status === 401) return make('session_expired', { sessionExpired: true });
    /* Supabase Auth refuses more sign-in emails than its hourly allowance with 429 (over_email_send_rate_limit); say so instead of "Something went wrong". */
    if (status === 429 || /^over_(email_send|sms_send|request)_rate_limit$/.test(code)) return make('rate_limited', { retry: true });
    if (status === 0 || (e.name === 'TypeError' && !code) || (!code && NETWORK_TEXT.test(text)) || e.name === 'AuthRetryableFetchError')
      return make('network', { retry: true });
    return make('unknown');
  }
  const notFound = () => new GHPError('not_found', MESSAGES.not_found, { code: 'zero_rows' });

  /* ---------------------------------------------------------------- write preparation (no passthrough) */
  const chars = s => [...s].length;   // PostgreSQL length() counts characters, not UTF-16 units
  const utf8Bytes = s => { let n = 0; for (const ch of s) { const c = ch.codePointAt(0); n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; } return n; };
  /* realm-safe: values may come from the calculator iframe, whose Object.prototype differs */
  const isPlainObject = v => v !== null && typeof v === 'object' && Object.prototype.toString.call(v) === '[object Object]'
    && (Object.getPrototypeOf(v) === null || Object.getPrototypeOf(Object.getPrototypeOf(v)) === null);
  const human = c => c.replace(/_id$/, '').replace(/_/g, ' ').replace(/^./, x => x.toUpperCase());

  function cleanValue(table, col, rule, raw, errors) {
    let v = raw;
    if (typeof v === 'string' && rule.type !== 'json') v = rule.multiline ? v.replace(/^\s+|\s+$/g, '') : v.trim();
    const empty = v === undefined || v === null || v === '';
    if (empty) {
      if (rule.notNull) { errors[col] = human(col) + ' is required.'; return undefined; }
      return null;
    }
    switch (rule.type) {
      case 'text':
        if (typeof v !== 'string') { errors[col] = human(col) + ' must be text.'; return undefined; }
        if (rule.min && chars(v) < rule.min) { errors[col] = human(col) + ' is required.'; return undefined; }
        if (rule.max && chars(v) > rule.max) { errors[col] = human(col) + ' must be at most ' + rule.max + ' characters.'; return undefined; }
        return v;
      case 'url':
        if (typeof v !== 'string' || !HTTPS_URL.test(v) || chars(v) > rule.max) { errors[col] = 'Avatar must be an https:// image URL.'; return undefined; }
        return v;
      case 'enum': {
        if (BLOCKED_VALUES[rule.name] && BLOCKED_VALUES[rule.name].includes(v)) { errors[col] = 'Marine machines are not supported. Gearhead Labs is automotive-only.'; errors.__code = 'marine_blocked'; return undefined; }
        if (!enumValues(rule.name).includes(v)) { errors[col] = human(col) + ' must be one of: ' + ENUMS[rule.name].map(e => e.label).join(', ') + '.'; return undefined; }
        return v;
      }
      case 'bool':
        if (typeof v !== 'boolean') { errors[col] = human(col) + ' must be true or false.'; return undefined; }
        return v;
      case 'int': {
        const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
        if (!Number.isInteger(n) || n < rule.min || n > rule.max) { errors[col] = human(col) + ' must be a whole number from ' + rule.min + ' to ' + rule.max + '.'; return undefined; }
        return n;
      }
      case 'uuid':
        if (typeof v !== 'string' || !UUID.test(v)) { errors[col] = human(col) + ' is not a valid reference.'; return undefined; }
        return v.toLowerCase();
      case 'analyzer':
        if (!ANALYZER_IDS.has(v)) { errors[col] = 'Unknown engineering analyzer.'; return undefined; }
        return v;
      case 'json': {
        if (!isPlainObject(v)) { errors[col] = human(col) + ' must be a structured object.'; return undefined; }
        let s; try { s = JSON.stringify(v); } catch (x) { errors[col] = human(col) + ' cannot be serialised.'; return undefined; }
        if (utf8Bytes(s) > JSON_MAX_BYTES) { errors[col] = human(col) + ' is too large (64 KB maximum).'; return undefined; }
        return JSON.parse(s);
      }
    }
    errors[col] = human(col) + ' is not accepted.'; return undefined;
  }

  function prepare(table, values, mode) {
    const c = TABLES[table];
    if (!c) throw new ValidationError({ table: 'Unknown table.' }, 'unknown_table');
    const allowed = mode === 'insert' ? c.insert : c.update;
    if (!allowed.length) {
      throw new ValidationError({ table: mode === 'insert' && table === 'saved_calculations'
        ? 'Saved calculations cannot be created from the browser yet: there is no approved calculation write path.'
        : human(table) + ' cannot be ' + (mode === 'insert' ? 'created' : 'changed') + ' from the browser.' }, 'forbidden_write');
    }
    if (!isPlainObject(values)) throw new ValidationError({ values: 'Expected an object of field values.' }, 'invalid');
    const keys = Object.keys(values), errors = {};
    const server = keys.filter(k => SERVER_CONTROLLED.includes(k));
    if (server.length) throw new ValidationError(Object.fromEntries(server.map(k => [k, human(k) + ' is set by the server.'])), 'server_controlled');
    const marine = keys.filter(k => MARINE_COLUMNS.includes(k));
    if (marine.length) throw new ValidationError(Object.fromEntries(marine.map(k => [k, 'Marine fields are not supported.'])), 'marine_blocked');
    const unknown = keys.filter(k => !allowed.includes(k));
    if (unknown.length) throw new ValidationError(Object.fromEntries(unknown.map(k => [k, human(k) + ' cannot be ' + (mode === 'insert' ? 'set' : 'changed') + ' here.'])), 'not_writable');
    const row = {}, rules = RULES[table] || {};
    for (const col of allowed) {
      const rule = rules[col];
      if (!(col in values)) { if (mode === 'insert' && rule && rule.required) errors[col] = human(col) + ' is required.'; continue; }
      const v = cleanValue(table, col, rule, values[col], errors);
      if (v !== undefined) row[col] = v;
    }
    const code = errors.__code; delete errors.__code;
    if (Object.keys(errors).length) throw new ValidationError(errors, code || 'invalid');
    if (mode === 'update' && !Object.keys(row).length) throw new ValidationError({ values: 'Nothing to change.' }, 'invalid');
    return row;
  }
  const prepareInsert = (table, values) => prepare(table, values, 'insert');
  const prepareUpdate = (table, patch) => prepare(table, patch, 'update');

  /* list() filters: only declared columns, only well-formed values */
  function prepareFilters(table, filters) {
    const c = TABLES[table];
    if (!c) throw new ValidationError({ table: 'Unknown table.' }, 'unknown_table');
    if (filters == null) return [];
    if (!isPlainObject(filters)) throw new ValidationError({ filters: 'Expected an object of filters.' }, 'invalid');
    return Object.entries(filters).map(([k, v]) => {
      if (!c.filters.includes(k)) throw new ValidationError({ [k]: human(k) + ' cannot be filtered on.' }, 'not_filterable');
      if (k.endsWith('_id') && k !== 'analyzer_id' && !(typeof v === 'string' && UUID.test(v))) throw new ValidationError({ [k]: human(k) + ' is not a valid reference.' }, 'invalid');
      if (k === 'analyzer_id' && !ANALYZER_IDS.has(v)) throw new ValidationError({ [k]: 'Unknown engineering analyzer.' }, 'invalid');
      if (k === 'kind' && !enumValues('component_kind').includes(v)) throw new ValidationError({ [k]: 'Unknown component kind.' }, 'invalid');
      if (k === 'pinned' && typeof v !== 'boolean') throw new ValidationError({ [k]: 'Pinned must be true or false.' }, 'invalid');
      if (k === 'canonical_field' && !(typeof v === 'string' && /^[a-z][a-z0-9_]*$/.test(v))) throw new ValidationError({ [k]: 'Unknown field.' }, 'invalid');
      return [k, typeof v === 'string' && k.endsWith('_id') && k !== 'analyzer_id' ? v.toLowerCase() : v];
    });
  }
  const isUuid = v => typeof v === 'string' && UUID.test(v);

  /* ---------------------------------------------------------------- entitlement view model (pf_my_entitlement) */
  const ANONYMOUS_ENTITLEMENT = deepFreeze({ signedIn: false, plan: 'free', isPremium: false, features: [], source: null, endsAt: null, isTrial: false });
  /* rows: the pf_my_entitlement() response (an array of at most one row, or a single row). Fails closed:
     anything unexpected reads as Free. Display only; the database enforces access. */
  function entitlementFromRpc(rows) {
    const r = Array.isArray(rows) ? rows[0] : rows;
    const free = { signedIn: true, plan: 'free', isPremium: false, features: [], source: null, endsAt: null, isTrial: false };
    if (!r || typeof r !== 'object' || r.is_premium !== true || typeof r.plan_key !== 'string' || r.plan_key === 'free') return deepFreeze(free);
    const features = Array.isArray(r.features) ? [...new Set(r.features.filter(f => FEATURES.includes(f)))].sort() : [];
    const endsAt = r.ends_at == null ? null : (isNaN(Date.parse(r.ends_at)) ? null : new Date(r.ends_at).toISOString());
    // endsAt is informational (refresh scheduling). The server already applied the time window; the browser clock is not trusted.
    const source = GRANT_SOURCES.includes(r.source) ? r.source : null;
    return deepFreeze({ signedIn: true, plan: r.plan_key, isPremium: true, features, source, endsAt, isTrial: source === 'trial' });
  }
  const hasFeature = (ent, feature) => !!ent && Array.isArray(ent.features) && ent.features.includes(feature);
  /* A Stripe trial arrives as a 'stripe' grant whose subscription status is 'trialing'. */
  function subscriptionView(row) {
    if (!row) return null;
    return deepFreeze({ id: row.stripe_subscription_id, status: row.status, periodEnd: row.current_period_end || null,
      cancelAtPeriodEnd: !!row.cancel_at_period_end, trialEnd: row.trial_end || null, isTrialing: row.status === 'trialing' });
  }
  function planLabel(ent, sub) {
    if (!ent || !ent.isPremium) return 'Free';
    return (ent.isTrial || (sub && sub.isTrialing)) ? 'Premium (trial)' : 'Premium';
  }

  /* ---------------------------------------------------------------- Phase 3A -> Foundation mapping (owner decisions 2-4)
     Accurate enum mappings only; anything that would lose meaning is kept as text in notes / description. */
  const VEHICLE_TYPE_MAP = {
    'Car': { value: 'automotive' }, 'Truck': { value: 'automotive', note: 'Body style: Truck' }, 'SUV': { value: 'automotive', note: 'Body style: SUV' },
    'Van': { value: 'automotive', note: 'Body style: Van' }, 'Race Car': { value: 'automotive', note: 'Body style: Race car' },
    'Motorcycle': { value: 'motorcycle' }, 'Off-Road': { value: 'other_custom', note: 'Vehicle type: Off-Road' }
  };
  const FUEL_MAP = {
    'Gasoline': { value: 'gasoline' }, 'Diesel': { value: 'diesel' }, 'Electric': { value: 'electric' }, 'Hybrid': { value: 'hybrid' },
    'Plug-in Hybrid': { value: 'hybrid', note: 'Fuel: Plug-in hybrid' }, 'E85 / Flex Fuel': { value: 'other', note: 'Fuel: E85 / flex fuel' },
    'Methanol': { value: 'other', note: 'Fuel: Methanol' }, 'Other': { value: 'other' }
  };
  const joinText = parts => { const s = parts.filter(p => typeof p === 'string' && p.trim()).map(p => p.trim()).join('\n'); return s || null; };
  /* Returns plain values for prepareInsert('machines' | 'machine_details' | 'components'); garage_id / machine_id are
     added by the caller once the rows exist. Unknown legacy values become Other / custom, with the original kept in notes. */
  function fromPhase3aVehicle(v) {
    v = v || {};
    const notes = [];
    const type = VEHICLE_TYPE_MAP[v.vehicle_type] || { value: 'other_custom', note: v.vehicle_type ? 'Vehicle type: ' + v.vehicle_type : null };
    const fuel = v.fuel_type ? (FUEL_MAP[v.fuel_type] || { value: 'other', note: 'Fuel: ' + v.fuel_type }) : { value: null };
    if (type.note) notes.push(type.note);
    if (fuel.note) notes.push(fuel.note);
    if (v.drivetrain) notes.push('Drivetrain: ' + v.drivetrain);   // no approved column (owner decision 2)
    const name = [v.year, v.make, v.model, v.trim].filter(x => x != null && String(x).trim()).join(' ') || 'My vehicle';
    const components = [];
    if (v.engine && String(v.engine).trim()) components.push({ kind: 'engine', label: String(v.engine).trim() });
    if (v.transmission && String(v.transmission).trim()) components.push({ kind: 'transmission', label: String(v.transmission).trim() });
    return {
      machine: { name, machine_type: type.value, power_source: fuel.value, is_hypothetical: false },
      details: { model_year: v.year == null || v.year === '' ? null : v.year, make: v.make || null, model: v.model || null, trim_level: v.trim || null,
        notes: joinText([v.notes, notes.length ? notes.join('\n') : null]), is_primary: !!v.is_primary },
      components
    };
  }
  /* Builds become Test Setups (owner decision 4): goals are kept in description; the old status is kept in notes. */
  function fromPhase3aBuild(b) {
    b = b || {};
    return {
      name: b.name || 'Test setup',
      description: joinText([b.description, b.goals ? 'Goals: ' + b.goals : null]),
      notes: joinText([b.notes, b.status ? 'Build status: ' + b.status : null])
    };
  }

  /* Drivetrain has no approved column (owner decision 2): it is kept as ONE managed line in machine_details.notes.
     splitDrivetrain() lifts it out for editing as a field; withDrivetrain() puts it back (or removes it). */
  const DRIVETRAIN_OPTIONS = ['RWD', 'FWD', 'AWD', '4WD'];
  const DRIVETRAIN_LINE = /^Drivetrain: (.+)$/m;
  function splitDrivetrain(notes) {
    if (typeof notes !== 'string' || !notes) return { drivetrain: null, notes: notes || null };
    const m = notes.match(DRIVETRAIN_LINE);
    if (!m) return { drivetrain: null, notes };
    const rest = notes.replace(DRIVETRAIN_LINE, '').replace(/\n{2,}/g, '\n').replace(/^\n+|\n+$/g, '');
    return { drivetrain: m[1].trim(), notes: rest || null };
  }
  function withDrivetrain(notes, drivetrain) {
    const base = splitDrivetrain(notes).notes;
    const d = typeof drivetrain === 'string' ? drivetrain.trim() : '';
    return joinText([base, d ? 'Drivetrain: ' + d : null]);
  }
  /* Engineering-bridge snapshot -> engineering_analyses columns (0406 names). */
  function analysisFromCapture(snap) {
    snap = snap || {};
    const inputs = snap.input_data || {};
    return { analyzer_id: snap.analyzer_id, inputs, inputs_unit_system: inputs.unit_system === 'metric' ? 'metric' : 'imperial',
      result_snapshot: snap.result_data || null };
  }

  const api = deepFreeze({
    ENUMS, BLOCKED_VALUES, MARINE_COLUMNS, SERVER_CONTROLLED, FEATURES, GRANT_SOURCES, PREMIUM_OFFERS, PREMIUM_PRICE_TEXT, RPC, TABLES, PROTECTED_TABLES,
    RULES, JSON_MAX_BYTES, ENGINEERING_CATEGORIES, ENGINEERING_CATALOG, PREMIUM_CALCULATORS, ANONYMOUS_ENTITLEMENT, MESSAGES,
    VEHICLE_TYPE_MAP, FUEL_MAP, DRIVETRAIN_OPTIONS
  });

  GHP.models = Object.freeze(Object.assign({}, api, {
    enumValues, labelFor, ValidationError, GHPError, mapError, notFound, prepareInsert, prepareUpdate, prepareFilters, isUuid,
    entitlementFromRpc, hasFeature, subscriptionView, planLabel, fromPhase3aVehicle, fromPhase3aBuild,
    splitDrivetrain, withDrivetrain, analysisFromCapture,
    ANALYZER_IDS, PREMIUM_CALC_IDS
  }));
})();
