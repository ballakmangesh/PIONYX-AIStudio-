import type { CategoryDefinition } from '../types/pionyx';

export const ANYTHING_ELSE_CATEGORY = 'Anything Else';

export const QUANTITY_UNIT_SUGGESTIONS: string[] = [
  'units',
  'visits',
  'jobs',
  'sq.ft',
  'kg',
  'tons',
  'quintals',
  'liters',
  'meters',
  'hours',
  'days',
  'months',
  'workers',
  'sets',
  'lots',
  'containers',
  'acres',
];

export const AVAILABILITY_PRESETS: string[] = [
  'Immediate / Same Day',
  'Within 3–7 Days',
  'Within 2–4 Weeks',
  'Ongoing / Monthly Contract',
  'Seasonal / Harvest Window',
  'Project / Turnkey Schedule',
];

/**
 * Complete A-to-Z global work, services, goods & industrial category taxonomy
 * covering daily household repairs, full house construction, agriculture,
 * fabrication, manufacturing, manpower, logistics, and unlimited custom sectors.
 */
export const BUILTIN_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'home-services-repairs',
    name: 'Home Services & Daily Repairs',
    shortName: 'Home Repairs',
    summary:
      'Electricians, plumbers, carpenters, painters, cleaners, domestic helpers & appliance repair',
    subcategories: [
      'Electricians & Home Wiring',
      'Plumbers & Leak Repair',
      'Carpenters & Woodwork',
      'Painters & Wall Putty',
      'Home, Sofa & Deep Cleaners',
      'Domestic Helpers, Cooks & Caregivers',
      'Appliance Repair (AC, Fridge, Washing Machine)',
      'Pest Control, Locksmith & Handyman',
    ],
  },
  {
    id: 'construction-civil',
    name: 'Construction & Civil Work',
    shortName: 'Construction',
    summary:
      'Complete house construction, architects, engineers, contractors, masons, renovation, interiors, waterproofing & building materials',
    subcategories: [
      'Complete House Construction (Turnkey)',
      'Architects & Structural Engineers',
      'Civil Contractors & Site Supervision',
      'Masons, Bricklayers & Construction Workers',
      'Renovation, Remodeling & Extensions',
      'Interior Design, Modular Kitchen & False Ceiling',
      'Waterproofing, Terrace & Damp Proofing',
      'Cement, Sand, TMT Steel & Building Materials',
      'Roads, Bridges & Industrial Infrastructure',
    ],
  },
  {
    id: 'agriculture-farming',
    name: 'Agriculture & Farming',
    shortName: 'Agriculture',
    summary: 'Seeds, fertilizers, crops, grains, vegetables, fruits & all farm products',
    subcategories: [
      'Seeds & Saplings',
      'Fertilizers & Bio-Nutrients',
      'Grains, Rice, Wheat & Pulses',
      'Fresh Vegetables',
      'Fruits & Orchards',
      'Spices, Oilseeds & Cash Crops',
      'Dairy, Poultry & Livestock',
      'Farm Equipment & Irrigation',
      'Organic & Other Farm Products',
    ],
  },
  {
    id: 'fabrication-machining',
    name: 'Fabrication & Machining',
    shortName: 'Fabrication & CNC',
    summary: 'MS, SS, aluminium, welding, CNC, VMC, laser cutting, lathe & engineering',
    subcategories: [
      'MS (Mild Steel) Fabrication',
      'SS (Stainless Steel) Fabrication',
      'Aluminium Fabrication & Extrusion',
      'TIG / MIG / Arc Welding',
      'CNC Turning & Machining',
      'VMC Precision Milling',
      'Fiber Laser & Plasma Cutting',
      'Lathe, Drilling & Grinding',
      'Heavy Structural Engineering',
    ],
  },
  {
    id: 'manufacturing-factories',
    name: 'Manufacturing & Factories',
    shortName: 'Manufacturing',
    summary: 'All manufacturing industries, factories, OEM/ODM & industrial businesses',
    subcategories: [
      'Contract & Job-Work Manufacturing',
      'OEM / Private Label Production',
      'Textile, Garment & Apparel Plants',
      'Plastics, Molding & Rubber Units',
      'Packaging, Corrugated & Printing',
      'Food & Beverage Processing',
      'Chemical & Pharmaceutical Plants',
      'Industrial Assembly & Factory Capacity',
    ],
  },
  {
    id: 'raw-materials-chemicals',
    name: 'Raw Materials & Chemicals',
    shortName: 'Raw Materials',
    summary: 'Metals, minerals, polymers, chemicals & bulk industrial supplies',
    subcategories: [
      'Ferrous Steel, Coils, Pipes & Sheets',
      'Non-Ferrous Copper, Brass & Aluminium',
      'Ores, Stones & Industrial Minerals',
      'Industrial Chemicals & Solvents',
      'Polymers, Resins & Granules',
      'Timber, Plywood & Paper Pulp',
      'Yarn, Cotton & Raw Fabrics',
      'Scrap & Recyclable Industrial Inputs',
    ],
  },
  {
    id: 'machinery-tools-parts',
    name: 'Machinery, Tools & Parts',
    shortName: 'Machinery & Tools',
    summary: 'Machinery, power tools, equipment, electric motors, pumps & spare parts',
    subcategories: [
      'Industrial & Factory Machinery',
      'Agricultural & Processing Machines',
      'Electric Motors, Drives & Gearboxes',
      'Submersible & Industrial Pumps',
      'Power Tools & Precision Hand Tools',
      'Compressors, Boilers & Generators',
      'Bearings, Valves, Belts & Spare Parts',
      'Used / Refurbished Machinery',
    ],
  },
  {
    id: 'jobs-manpower',
    name: 'Jobs, Manpower & Workers',
    shortName: 'Jobs & Manpower',
    summary: 'Employers seeking workers, workers seeking jobs, skilled & unskilled labor',
    subcategories: [
      'Welders, Fitters & Fabricators',
      'CNC, VMC & Machine Operators',
      'Engineers (Mechanical, Civil, Electrical)',
      'Technicians, Electricians & Mechanics',
      'Masons, Carpenters & Site Supervisors',
      'Unskilled Workers, Helpers & Loaders',
      'Labor Contractors & Crew Supply',
      'Employers Hiring Staff',
      'Workers & Professionals Seeking Jobs',
    ],
  },
  {
    id: 'wholesale-retail-trading',
    name: 'Wholesale, Retail & Trading',
    shortName: 'Wholesale & Retail',
    summary: 'Wholesale lots, retail shops, distributors, dealers, suppliers & traders',
    subcategories: [
      'Bulk Wholesale Supply',
      'Retail Store Stock & Inventory',
      'Regional Distributors & Stockists',
      'Authorized Dealers & Franchises',
      'Direct Factory Suppliers',
      'Commodity Traders & Sourcing Agents',
    ],
  },
  {
    id: 'import-export-logistics',
    name: 'Import, Export & Logistics',
    shortName: 'Import / Export',
    summary: 'International trade, ocean/air shipping, customs, freight & road transport',
    subcategories: [
      'International Export Lots',
      'Global Import Sourcing',
      'Ocean & Air Container Freight',
      'Customs Clearance & Trade Documentation',
      'Road Trucking & Fleet Logistics',
      'Warehousing & Cold Chain Storage',
      'Local Courier & Parcel Delivery',
    ],
  },
  {
    id: 'electronics-it-tech',
    name: 'Electronics, IT & Technology',
    shortName: 'Electronics & IT',
    summary: 'Mobile phones, computers, software, IT services, PCB & tech hardware',
    subcategories: [
      'Mobile Phones & Accessories',
      'Computers, Laptops & Servers',
      'Software, Web & Pi App Development',
      'UI/UX Design & Digital Products',
      'IT Support, Cloud & Networking',
      'Industrial Electronics, PLC & Sensors',
      'CCTV, Audio & Consumer Gadgets',
    ],
  },
  {
    id: 'healthcare-education-pro',
    name: 'Healthcare, Education & Services',
    shortName: 'Health & Education',
    summary: 'Medical supplies, wellness, education, vocational training & pro services',
    subcategories: [
      'Medical Devices & Clinic Supplies',
      'Healthcare & Wellness Services',
      'School, College & Exam Tutoring',
      'Vocational & Technical Skill Training',
      'Accounting, Tax & Legal Advisory',
      'Business, Engineering & Audit Consulting',
    ],
  },
  {
    id: 'vehicles-automotive',
    name: 'Vehicles & Automotive',
    shortName: 'Vehicles & Auto',
    summary: 'Cars, commercial vehicles, tractors, auto parts, vehicle repairs & transport',
    subcategories: [
      'Vehicle Repair, Mechanic & Body Work',
      'Two-Wheeler & Car Servicing',
      'Cars, Two-Wheelers & EVs',
      'Trucks, Vans & Commercial Vehicles',
      'Tractors & Heavy Utility Vehicles',
      'Automobile Spare Parts & Accessories',
      'Tyres, Lubricants & Auto Batteries',
      'Vehicle Rental & Driver Services',
    ],
  },
  {
    id: 'real-estate-property',
    name: 'Real Estate & Property',
    shortName: 'Real Estate',
    summary: 'Houses, agricultural land, commercial shops, warehouses & factory plots',
    subcategories: [
      'Houses, Flats & Residential Rental',
      'Agricultural & Farm Land',
      'Commercial Shops, Showrooms & Offices',
      'Industrial Plots & Factory Sheds',
      'Warehouses & Storage Yards',
      'Property Management & Valuation',
    ],
  },
  {
    id: 'home-apparel-lifestyle',
    name: 'Home, Apparel, Food & Lifestyle',
    shortName: 'Home & Lifestyle',
    summary: 'Home products, furniture, clothing, groceries, handicrafts & daily needs',
    subcategories: [
      'Home Appliances & Kitchenware',
      'Furniture, Carpentry & Furnishings',
      'Clothing, Textiles & Footwear',
      'Groceries, Bakery & Packaged Food',
      'Handcrafted & Artisan Goods',
      'Personal Care & Household Essentials',
    ],
  },
  {
    id: 'energy-solar-environment',
    name: 'Energy, Solar & Environment',
    shortName: 'Energy & Solar',
    summary: 'Solar panels, inverters, batteries, electrical gear & green services',
    subcategories: [
      'Solar Panels & Rooftop Installations',
      'Inverters, UPS & Lithium Batteries',
      'Electrical Switchgear, Cables & Panels',
      'EV Chargers & Power Backup Systems',
      'Water Treatment & Filtration Plants',
      'Recycling & Environmental Services',
    ],
  },
  {
    id: 'hospitality-events-tourism',
    name: 'Hospitality, Events & Tourism',
    shortName: 'Hospitality & Events',
    summary: 'Hotels, travel, tourism, catering, decor & event management services',
    subcategories: [
      'Hotels, Resorts & Homestays',
      'Travel Agencies & Local Guides',
      'Event Catering & Bulk Food Service',
      'Wedding & Corporate Event Planning',
      'Stage, Audio, Lighting & Photography',
    ],
  },
  {
    id: 'anything-else',
    name: ANYTHING_ELSE_CATEGORY,
    shortName: 'Anything Else',
    summary: 'Any other lawful product, repair, material, skill, service, or custom requirement',
    subcategories: [
      'Custom Product Request / Supply',
      'Custom Home or Local Service',
      'Custom Industrial Requirement',
      'Community & Local Exchange',
      'Other Lawful Need or Offer',
    ],
  },
];

export function mergeCategories(
  customCategories: CategoryDefinition[]
): CategoryDefinition[] {
  const byName = new Map<string, CategoryDefinition>();

  for (const cat of BUILTIN_CATEGORIES) {
    byName.set(cat.name.toLowerCase(), {
      ...cat,
      subcategories: [...cat.subcategories],
    });
  }

  for (const custom of customCategories) {
    const key = custom.name.trim().toLowerCase();
    if (!key) continue;
    const existing = byName.get(key);
    if (existing) {
      const mergedSubs = Array.from(
        new Set([...existing.subcategories, ...custom.subcategories.map((s) => s.trim()).filter(Boolean)])
      );
      byName.set(key, { ...existing, subcategories: mergedSubs });
    } else {
      byName.set(key, {
        ...custom,
        isCustom: true,
        subcategories: Array.from(new Set(custom.subcategories.map((s) => s.trim()).filter(Boolean))),
      });
    }
  }

  const all = Array.from(byName.values());
  const anythingElse = all.find((c) => c.name === ANYTHING_ELSE_CATEGORY);
  const rest = all.filter((c) => c.name !== ANYTHING_ELSE_CATEGORY);
  return anythingElse ? [...rest, anythingElse] : rest;
}
