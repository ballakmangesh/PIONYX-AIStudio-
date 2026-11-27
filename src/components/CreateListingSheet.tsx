import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { X, Plus, ShieldCheck } from 'lucide-react';
import {
  MARKET_TYPES,
  TRADE_SCOPES,
  type CategoryDefinition,
  type IntroLanguage,
  type Listing,
  type ListingType,
  type MarketType,
  type PiAuthenticatedUser,
  type QuotationMode,
  type SupportedCurrency,
  type TradeScope,
} from '../types/pionyx';
import {
  ANYTHING_ELSE_CATEGORY,
  AVAILABILITY_PRESETS,
  QUANTITY_UNIT_SUGGESTIONS,
} from '../data/categories';
import { calculateSellerSettlement, formatPi, roundPi } from '../lib/piSdk';
import { checkProhibitedContent } from '../lib/safety';

interface CreateListingSheetProps {
  open: boolean;
  initialType: ListingType;
  preset?: Partial<Listing>;
  categories: CategoryDefinition[];
  piUser: PiAuthenticatedUser | null;
  language: IntroLanguage;
  onClose: () => void;
  onAddCustomCategory: (categoryName: string, subcategoryName?: string) => void;
  onSubmit: (data: {
    type: ListingType;
    title: string;
    description: string;
    category: string;
    subcategory: string;
    quantity: number;
    unit: string;
    currency: SupportedCurrency;
    pricePi: number;
    labourCost?: number;
    materialCost?: number;
    taxRate: number;
    quotationMode: QuotationMode;
    specifications: string;
    location: string;
    availability: string;
    marketType: MarketType;
    tradeScope: TradeScope;
  }) => void;
}

const CUSTOM_CATEGORY_SENTINEL = '__ADD_CUSTOM_CATEGORY__';
const CUSTOM_SUBCATEGORY_SENTINEL = '__ADD_CUSTOM_SUBCATEGORY__';

export function CreateListingSheet({
  open,
  initialType,
  preset,
  categories,
  piUser,
  language,
  onClose,
  onAddCustomCategory,
  onSubmit,
}: CreateListingSheetProps) {
  const [type, setType] = useState<ListingType>(initialType);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Home Services & Daily Repairs');
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('');
  const [customSubcategoryName, setCustomSubcategoryName] = useState('');
  const [quotationMode, setQuotationMode] = useState<QuotationMode>('fixed');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('units');
  const [pricePi, setPricePi] = useState('');
  const [labourCost, setLabourCost] = useState('');
  const [materialCost, setMaterialCost] = useState('');
  const [taxRate, setTaxRate] = useState('0');
  const [specifications, setSpecifications] = useState('');
  const [location, setLocation] = useState('');
  const [availability, setAvailability] = useState(AVAILABILITY_PRESETS[0]);
  const [marketType, setMarketType] = useState<MarketType>('Individual');
  const [tradeScope, setTradeScope] = useState<TradeScope>('Local');
  const [formError, setFormError] = useState<string | null>(null);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.name === selectedCategory) || null,
    [categories, selectedCategory]
  );

  useEffect(() => {
    if (!open) return;
    const defaultCat = preset?.category || categories[0]?.name || ANYTHING_ELSE_CATEGORY;
    const catObj = categories.find((c) => c.name === defaultCat);
    const defaultSub = preset?.subcategory || catObj?.subcategories[0] || '';

    setType(initialType);
    setTitle(preset?.title || '');
    setDescription(preset?.description || '');
    setSelectedCategory(defaultCat);
    setCustomCategoryName('');
    setSelectedSubcategory(defaultSub);
    setCustomSubcategoryName('');
    setQuotationMode(preset?.quotationMode || 'fixed');
    setQuantity(preset?.quantity ? String(preset.quantity) : '1');
    setUnit(preset?.unit || 'units');
    setPricePi(preset?.pricePi ? String(preset.pricePi) : '');
    setLabourCost(preset?.labourCost ? String(preset.labourCost) : '');
    setMaterialCost(preset?.materialCost ? String(preset.materialCost) : '');
    setTaxRate(preset?.taxRate ? String(preset.taxRate) : '0');
    setSpecifications(preset?.specifications || '');
    setLocation(preset?.location || '');
    setAvailability(preset?.availability || AVAILABILITY_PRESETS[0]);
    setMarketType(preset?.marketType || 'Individual');
    setTradeScope(preset?.tradeScope || 'Local');
    setFormError(null);
  }, [open, initialType, preset, categories]);

  if (!open) return null;

  const isAddingCustomCategory = selectedCategory === CUSTOM_CATEGORY_SENTINEL;
  const isAddingCustomSubcategory =
    isAddingCustomCategory ||
    selectedSubcategory === CUSTOM_SUBCATEGORY_SENTINEL ||
    selectedCategory === ANYTHING_ELSE_CATEGORY;

  const parsedQty = Math.max(0, Number.parseFloat(quantity) || 0);
  const parsedLabour = Math.max(0, Number.parseFloat(labourCost) || 0);
  const parsedMaterial = Math.max(0, Number.parseFloat(materialCost) || 0);
  const parsedDirectPrice = Math.max(0, Number.parseFloat(pricePi) || 0);
  const effectiveUnitPrice =
    quotationMode === 'quotation' && (parsedLabour > 0 || parsedMaterial > 0)
      ? roundPi(parsedLabour + parsedMaterial)
      : parsedDirectPrice;
  const parsedTaxRate = Math.min(40, Math.max(0, Number.parseFloat(taxRate) || 0));

  const subtotal = roundPi(parsedQty * effectiveUnitPrice);
  const taxAmount = roundPi(subtotal * (parsedTaxRate / 100));
  const grossTotal = roundPi(subtotal + taxAmount);
  const settlement = calculateSellerSettlement(grossTotal, true);

  const handleCategoryChange = (nextCat: string) => {
    setSelectedCategory(nextCat);
    if (nextCat === CUSTOM_CATEGORY_SENTINEL) {
      setSelectedSubcategory(CUSTOM_SUBCATEGORY_SENTINEL);
      return;
    }
    const found = categories.find((c) => c.name === nextCat);
    setSelectedSubcategory(found?.subcategories[0] || CUSTOM_SUBCATEGORY_SENTINEL);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    const resolvedCategory = isAddingCustomCategory
      ? customCategoryName.trim()
      : selectedCategory.trim();
    const resolvedSubcategory = isAddingCustomSubcategory
      ? customSubcategoryName.trim() ||
        (selectedCategory === ANYTHING_ELSE_CATEGORY ? 'Custom Lawful Requirement' : 'General')
      : selectedSubcategory.trim() || 'General';

    if (!resolvedCategory || resolvedCategory.length < 2) {
      setFormError('Please select a category or enter your custom category name.');
      return;
    }
    if (cleanTitle.length < 4) {
      setFormError('Please describe what you need or offer in the title (at least 4 characters).');
      return;
    }
    if (cleanDesc.length < 8) {
      setFormError('Please add details in your own words so smart matching can pair your post.');
      return;
    }

    // Strict prohibited/illegal items & wallet secret seed guardrail
    const combinedText = `${resolvedCategory} ${resolvedSubcategory} ${cleanTitle} ${cleanDesc} ${specifications}`;
    const safety = checkProhibitedContent(combinedText, language);
    if (!safety.allowed) {
      setFormError(
        safety.reason || 'Illegal products, unlawful services, or private keys are prohibited on PIONYX.'
      );
      return;
    }

    if (!Number.isFinite(parsedQty) || parsedQty <= 0 || parsedQty > 10000000) {
      setFormError('Quantity must be a positive number.');
      return;
    }
    if (!Number.isFinite(effectiveUnitPrice) || effectiveUnitPrice <= 0 || effectiveUnitPrice > 100000000) {
      setFormError('Please enter a valid Pi (π) unit price (or labour/material breakdown) greater than 0.');
      return;
    }

    if (isAddingCustomCategory || selectedSubcategory === CUSTOM_SUBCATEGORY_SENTINEL) {
      onAddCustomCategory(resolvedCategory, resolvedSubcategory);
    }

    onSubmit({
      type,
      title: cleanTitle,
      description: cleanDesc,
      category: resolvedCategory,
      subcategory: resolvedSubcategory,
      quantity: Math.round(parsedQty * 100) / 100,
      unit: unit.trim() || 'units',
      currency: 'PI',
      pricePi: roundPi(effectiveUnitPrice),
      labourCost: parsedLabour > 0 ? roundPi(parsedLabour) : undefined,
      materialCost: parsedMaterial > 0 ? roundPi(parsedMaterial) : undefined,
      taxRate: parsedTaxRate,
      quotationMode,
      specifications: specifications.trim() || 'Standard lawful specifications as described',
      location: location.trim() || (tradeScope === 'International' ? 'Worldwide' : 'Local / Flexible'),
      availability: availability.trim() || 'Immediate / Same Day',
      marketType,
      tradeScope,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-listing-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141020] text-[#F4F1FA] shadow-2xl">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-white/20" />
        </div>

        <div className="sticky top-0 z-10 bg-[#141020]/95 backdrop-blur-md px-5 sm:px-6 pt-4 pb-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div>
            <h2 id="create-listing-title" className="font-display text-lg font-bold text-white">
              {language === 'hi'
                ? 'कोई भी वैध आवश्यकता या प्रस्ताव पोस्ट करें (केवल Pi)'
                : 'Post Any Lawful Need, Work or Offer (Pi Only)'}
            </h2>
            <p className="text-xs text-[#A89FC2] mt-0.5">
              Agriculture, home repairs, house construction & heavy industry · Priced strictly in Pi (π).
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close listing form"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {/* NEED vs OFFER segmented selector */}
          <div>
            <span className="block text-xs font-medium text-[#B8AFCE] mb-2">Listing Type</span>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0B0812] border border-white/10">
              {(['NEED', 'OFFER'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    type === option ? 'bg-[#7C3AED] text-white' : 'text-[#A89FC2] hover:text-white'
                  }`}
                >
                  {option === 'NEED' ? 'I NEED (Buyer / Employer)' : 'I OFFER (Seller / Worker)'}
                </button>
              ))}
            </div>
          </div>

          {/* Category & Subcategory */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="listing-category" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Category (A–Z or Custom)
              </label>
              <select
                id="listing-category"
                value={selectedCategory}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7C3AED]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name} className="bg-[#141020] text-white">
                    {cat.name}
                  </option>
                ))}
                <option value={CUSTOM_CATEGORY_SENTINEL} className="bg-[#141020] text-[#F6CA65]">
                  + Add Unlimited Custom Category…
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="listing-subcategory" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Subcategory / Specialty
              </label>
              {isAddingCustomCategory ? (
                <input
                  id="listing-subcategory"
                  type="text"
                  maxLength={70}
                  value={customSubcategoryName}
                  onChange={(e) => setCustomSubcategoryName(e.target.value)}
                  placeholder="Enter any subcategory or trade"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
                />
              ) : (
                <select
                  id="listing-subcategory"
                  value={selectedSubcategory}
                  onChange={(e) => setSelectedSubcategory(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                >
                  {(activeCategoryObj?.subcategories || []).map((sub) => (
                    <option key={sub} value={sub} className="bg-[#141020] text-white">
                      {sub}
                    </option>
                  ))}
                  <option value={CUSTOM_SUBCATEGORY_SENTINEL} className="bg-[#141020] text-[#F6CA65]">
                    + Type Custom Subcategory…
                  </option>
                </select>
              )}
            </div>
          </div>

          {isAddingCustomCategory && (
            <div>
              <label htmlFor="custom-category-input" className="block text-xs font-medium text-[#F6CA65] mb-1.5">
                New Custom Category Name
              </label>
              <div className="relative">
                <Plus
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#E8B143]"
                  aria-hidden="true"
                />
                <input
                  id="custom-category-input"
                  type="text"
                  required
                  maxLength={60}
                  value={customCategoryName}
                  onChange={(e) => setCustomCategoryName(e.target.value)}
                  placeholder="e.g. Borewell Drilling, Terrace Gardening, Cold Storage…"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-[#E8B143]/40 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#E8B143]"
                />
              </div>
            </div>
          )}

          {!isAddingCustomCategory &&
            (selectedSubcategory === CUSTOM_SUBCATEGORY_SENTINEL ||
              selectedCategory === ANYTHING_ELSE_CATEGORY) && (
              <div>
                <label
                  htmlFor="custom-subcategory-input"
                  className="block text-xs font-medium text-[#F6CA65] mb-1.5"
                >
                  {selectedCategory === ANYTHING_ELSE_CATEGORY
                    ? 'Specific Type (Anything Else — in your own words)'
                    : 'Custom Subcategory Name'}
                </label>
                <input
                  id="custom-subcategory-input"
                  type="text"
                  maxLength={70}
                  value={customSubcategoryName}
                  onChange={(e) => setCustomSubcategoryName(e.target.value)}
                  placeholder="Type any lawful product, repair, skill, or industrial specialty…"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-[#E8B143]/40 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#E8B143]"
                />
              </div>
            )}

          {/* Title */}
          <div>
            <label htmlFor="listing-title" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
              Requirement / Offer Headline (in your own words)
            </label>
            <input
              id="listing-title"
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'NEED'
                  ? 'e.g. Plumber for bathroom leak, Full 2BHK house build, or 40 quintals rice'
                  : 'e.g. Licensed Electrician, Complete House Contractor, or CNC Laser Job Work'
              }
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          {/* Pi-Only Currency Indicator & Quotation Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <span className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Settlement Currency
              </span>
              <div className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-[#E8B143]/30 flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-[#F6CA65]">Pi (π) Only</span>
                <span className="text-[#9E94BA]">Official Pi SDK</span>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Pricing Format
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0B0812] border border-white/12">
                <button
                  type="button"
                  onClick={() => setQuotationMode('fixed')}
                  className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    quotationMode === 'fixed'
                      ? 'bg-[#261D3D] text-white'
                      : 'text-[#A89FC2] hover:text-white'
                  }`}
                >
                  Fixed Price
                </button>
                <button
                  type="button"
                  onClick={() => setQuotationMode('quotation')}
                  className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    quotationMode === 'quotation'
                      ? 'bg-[#261D3D] text-[#F6CA65]'
                      : 'text-[#A89FC2] hover:text-white'
                  }`}
                >
                  Labour + Material Quote
                </button>
              </div>
            </div>
          </div>

          {/* Labour & Material Cost Breakdown (for Quotation Mode) */}
          {quotationMode === 'quotation' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#0B0812] border border-white/[0.08]">
              <div>
                <label htmlFor="labour-cost" className="block text-[11px] font-medium text-[#B8AFCE] mb-1">
                  Labour / {unit || 'unit'} (π)
                </label>
                <input
                  id="labour-cost"
                  type="number"
                  min={0}
                  step="any"
                  value={labourCost}
                  onChange={(e) => setLabourCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#141020] border border-white/12 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label htmlFor="material-cost" className="block text-[11px] font-medium text-[#B8AFCE] mb-1">
                  Material / {unit || 'unit'} (π)
                </label>
                <input
                  id="material-cost"
                  type="number"
                  min={0}
                  step="any"
                  value={materialCost}
                  onChange={(e) => setMaterialCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#141020] border border-white/12 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label htmlFor="tax-rate" className="block text-[11px] font-medium text-[#B8AFCE] mb-1">
                  Applicable Tax (%)
                </label>
                <input
                  id="tax-rate"
                  type="number"
                  min={0}
                  max={40}
                  step="any"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#141020] border border-white/12 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            </div>
          )}

          {/* Quantity, Unit, and Unit Price in Pi */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="listing-quantity" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Quantity
              </label>
              <input
                id="listing-quantity"
                type="number"
                min={0.01}
                step="any"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 font-mono text-sm text-white tabular-nums focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label htmlFor="listing-unit" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Unit
              </label>
              <input
                id="listing-unit"
                list="pionyx-unit-suggestions"
                type="text"
                maxLength={24}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="jobs, sq.ft, kg"
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
              />
              <datalist id="pionyx-unit-suggestions">
                {QUANTITY_UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="listing-price" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Rate / {unit || 'unit'} (π)
              </label>
              <input
                id="listing-price"
                type="number"
                min={0.01}
                step="any"
                required={!(quotationMode === 'quotation' && (parsedLabour > 0 || parsedMaterial > 0))}
                value={
                  quotationMode === 'quotation' && (parsedLabour > 0 || parsedMaterial > 0)
                    ? String(effectiveUnitPrice)
                    : pricePi
                }
                readOnly={quotationMode === 'quotation' && (parsedLabour > 0 || parsedMaterial > 0)}
                onChange={(e) => setPricePi(e.target.value)}
                placeholder="25.00"
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 font-mono text-sm text-[#F6CA65] tabular-nums placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>
          </div>

          {/* Market Scale & Trade Scope */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="listing-market-type" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Market Scale
              </label>
              <select
                id="listing-market-type"
                value={marketType}
                onChange={(e) => setMarketType(e.target.value as MarketType)}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7C3AED]"
              >
                {MARKET_TYPES.map((mt) => (
                  <option key={mt} value={mt} className="bg-[#141020] text-white">
                    {mt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#B8AFCE] mb-1.5">Trade Reach</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B0812] border border-white/12">
                {TRADE_SCOPES.map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setTradeScope(scope)}
                    className={`min-h-[36px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      tradeScope === scope
                        ? 'bg-[#261D3D] text-[#F6CA65]'
                        : 'text-[#A89FC2] hover:text-white'
                    }`}
                  >
                    {scope}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Location & Availability */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="listing-location" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Location (City, Area / Port / Country)
              </label>
              <input
                id="listing-location"
                type="text"
                maxLength={80}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Bengaluru, Indore, or Worldwide"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label htmlFor="listing-availability" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
                Availability / Timeline
              </label>
              <input
                id="listing-availability"
                list="pionyx-availability-presets"
                type="text"
                maxLength={60}
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                placeholder="Immediate / Same Day, Within 7 Days…"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
              />
              <datalist id="pionyx-availability-presets">
                {AVAILABILITY_PRESETS.map((presetLabel) => (
                  <option key={presetLabel} value={presetLabel} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Specifications */}
          <div>
            <label htmlFor="listing-specs" className="block text-xs font-medium text-[#B8AFCE] mb-1.5">
              Specifications, Grade, Licenses & Scope
            </label>
            <input
              id="listing-specs"
              type="text"
              maxLength={180}
              value={specifications}
              onChange={(e) => setSpecifications(e.target.value)}
              placeholder="e.g. ISI materials, licensed electrician, M25 concrete, 90-day warranty…"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED]"
            />
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="listing-description"
              className="block text-xs font-medium text-[#B8AFCE] mb-1.5"
            >
              Full Details (in your own words — lawful goods & services only)
            </label>
            <textarea
              id="listing-description"
              rows={3}
              required
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your exact work, service, material, or product requirement…"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#6E6589] focus:outline-none focus:border-[#7C3AED] resize-none"
            />
          </div>

          {/* Transparent Financial Summary */}
          <div className="pt-3 border-t border-white/[0.08] space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[#C7BFE0]">
              <span>Estimated Gross Total (Pi Only · Zero Hidden Fees)</span>
              <span className="font-mono font-semibold text-[#F6CA65] tabular-nums">
                {formatPi(grossTotal)}
              </span>
            </div>
            {parsedTaxRate > 0 && (
              <div className="flex items-center justify-between text-[#9E94BA]">
                <span>Includes Applicable Tax ({parsedTaxRate}%)</span>
                <span className="font-mono tabular-nums">{formatPi(taxAmount)}</span>
              </div>
            )}
            {type === 'OFFER' ? (
              <div className="flex items-center justify-between text-[#9E94BA]">
                <span>2% Seller Fee (eligible confirmed completed orders only)</span>
                <span className="font-mono tabular-nums">
                  {formatPi(settlement.sellerFeePi)} · Net {formatPi(settlement.sellerNetPi)}
                </span>
              </div>
            ) : (
              <p className="text-[#9E94BA]">Buyers and employers pay 0% platform fee.</p>
            )}
            <p className="text-[#857BA1] pt-1 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E8B143] shrink-0" aria-hidden="true" />
              <span>
                {piUser
                  ? `Publishing as verified Pioneer @${piUser.username}. Illegal items and wallet keys are automatically blocked.`
                  : 'Lawful goods & services only. Never share your Pi passphrase or private key.'}
              </span>
            </p>
          </div>

          {formError && (
            <p
              role="alert"
              className="text-xs text-rose-200 bg-rose-500/10 border border-rose-400/30 rounded-xl px-3.5 py-2.5"
            >
              {formError}
            </p>
          )}

          <div className="pt-2 flex items-center gap-3 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-5 rounded-xl border border-white/12 text-sm font-medium text-[#C7BFE0] hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] active:scale-[0.98] text-white text-sm font-semibold transition-all cursor-pointer"
            >
              {type === 'NEED' ? 'Publish Need & Match' : 'Publish Offer & Match'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
