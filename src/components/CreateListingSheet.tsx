import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Film,
  ImagePlus,
  MapPin,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  MARKET_TYPES,
  TRADE_SCOPES,
  type CategoryDefinition,
  type IntroLanguage,
  type Listing,
  type ListingMediaItem,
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
import { getCategoryFormCopy, getCategoryFormPreset } from '../lib/categoryFormConfig';
import {
  MAX_MEDIA_ITEMS_PER_LISTING,
  formatFileSize,
  prepareMediaFile,
  type PreparedMediaUpload,
} from '../lib/mediaStorage';
import { formatPi } from '../lib/piSdk';
import { checkProhibitedContent } from '../lib/safety';

export interface CreateListingPayload {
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
  media?: ListingMediaItem[];
  mediaUploads?: PreparedMediaUpload[];
}

interface CreateListingSheetProps {
  open: boolean;
  initialType: ListingType;
  preset?: Partial<Listing>;
  categories: CategoryDefinition[];
  piUser: PiAuthenticatedUser | null;
  language: IntroLanguage;
  onClose: () => void;
  onAddCustomCategory: (categoryName: string, subcategoryName?: string) => void;
  onSubmit: (payload: CreateListingPayload) => void;
}

type PostStep = 0 | 1 | 2 | 3 | 4 | 5;

interface StepDef {
  index: PostStep;
  en: string;
  hi: string;
}

const STEPS: StepDef[] = [
  { index: 0, en: 'NEED/OFFER', hi: 'प्रकार' },
  { index: 1, en: 'Details', hi: 'विवरण' },
  { index: 2, en: 'Photo/Video', hi: 'फ़ोटो/वीडियो' },
  { index: 3, en: 'Pi Price', hi: 'Pi कीमत' },
  { index: 4, en: 'Location', hi: 'स्थान' },
  { index: 5, en: 'Post Now', hi: 'पोस्ट करें' },
];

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
  const [step, setStep] = useState<PostStep>(0);
  const [type, setType] = useState<ListingType>(initialType);
  const [category, setCategory] = useState<string>(
    categories[0]?.name || ANYTHING_ELSE_CATEGORY
  );
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [creatingCustomCategory, setCreatingCustomCategory] = useState(false);
  const [categorySearch, setCategorySearch] = useState('');

  const [subcategory, setSubcategory] = useState<string>('');
  const [customSubcategoryInput, setCustomSubcategoryInput] = useState('');
  const [creatingCustomSubcategory, setCreatingCustomSubcategory] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [specifications, setSpecifications] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('visits');

  // Price / Budget state
  const [priceBasis, setPriceBasis] = useState<'unit' | 'total'>('unit');
  const [priceInput, setPriceInput] = useState('');
  const [quotationMode, setQuotationMode] = useState<QuotationMode>('fixed');
  const [labourCost, setLabourCost] = useState('');
  const [materialCost, setMaterialCost] = useState('');
  const [taxRate, setTaxRate] = useState('0');

  // Location & Reach state
  const [location, setLocation] = useState('');
  const [availability, setAvailability] = useState(AVAILABILITY_PRESETS[0]);
  const [marketType, setMarketType] = useState<MarketType>('Individual');
  const [tradeScope, setTradeScope] = useState<TradeScope>('Local');

  // Media Uploads state
  const [uploads, setUploads] = useState<PreparedMediaUpload[]>([]);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const isHi = language === 'hi';
  const isNeed = type === 'NEED';

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.name === category) || categories[0],
    [categories, category]
  );

  const formPreset = useMemo(() => getCategoryFormPreset(category), [category]);
  const formCopy = useMemo(
    () => getCategoryFormCopy(category, type, language),
    [category, type, language]
  );

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.shortName.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.subcategories.some((s) => s.toLowerCase().includes(q))
    );
  }, [categories, categorySearch]);

  useEffect(() => {
    if (!open) return;
    const defaultCat =
      preset?.category || categories[0]?.name || ANYTHING_ELSE_CATEGORY;
    const catObj = categories.find((c) => c.name === defaultCat) || categories[0];
    const presetConfig = getCategoryFormPreset(defaultCat);

    setStep(0);
    setType(preset?.type || initialType);
    setCategory(defaultCat);
    setCreatingCustomCategory(false);
    setCustomCategoryInput('');
    setCategorySearch('');

    setSubcategory(preset?.subcategory || catObj?.subcategories[0] || '');
    setCreatingCustomSubcategory(false);
    setCustomSubcategoryInput('');

    setTitle(preset?.title || '');
    setDescription(preset?.description || '');
    setSpecifications(preset?.specifications || '');
    setQuantity(preset?.quantity ? String(preset.quantity) : '1');
    setUnit(preset?.unit || presetConfig.defaultUnit);

    setPriceBasis('unit');
    setPriceInput(preset?.pricePi ? String(preset.pricePi) : '');
    setQuotationMode(preset?.quotationMode || 'fixed');
    setLabourCost(preset?.labourCost ? String(preset.labourCost) : '');
    setMaterialCost(preset?.materialCost ? String(preset.materialCost) : '');
    setTaxRate(preset?.taxRate ? String(preset.taxRate) : '0');

    setLocation(preset?.location || '');
    setAvailability(preset?.availability || AVAILABILITY_PRESETS[0]);
    setMarketType(preset?.marketType || 'Individual');
    setTradeScope(preset?.tradeScope || 'Local');

    setUploads([]);
    setMediaBusy(false);
    setMediaError(null);
    setError(null);
  }, [open, initialType, preset, categories]);

  // Reset scroll to top of sheet body when switching steps
  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const qtyNum = Math.max(0.01, Number(quantity) || 1);
  const labourNum = Math.max(0, Number(labourCost) || 0);
  const materialNum = Math.max(0, Number(materialCost) || 0);
  const taxNum = Math.min(50, Math.max(0, Number(taxRate) || 0));

  const rawPriceNum = Number(priceInput) || 0;
  const computedUnitPi =
    !isNeed && quotationMode === 'quotation'
      ? Number((labourNum + materialNum).toFixed(4))
      : priceBasis === 'total'
        ? Number((rawPriceNum / qtyNum).toFixed(4))
        : Number(rawPriceNum.toFixed(4));

  const subtotalPi = Number((computedUnitPi * qtyNum).toFixed(4));
  const taxAmountPi = Number(((subtotalPi * taxNum) / 100).toFixed(4));
  const grossTotalPi = Number((subtotalPi + taxAmountPi).toFixed(4));
  const sellerFeePreviewPi = Number((grossTotalPi * 0.02).toFixed(4));
  const sellerNetPreviewPi = Number((grossTotalPi - sellerFeePreviewPi).toFixed(4));

  const resolvedCategory = creatingCustomCategory
    ? customCategoryInput.trim()
    : category;
  const resolvedSubcategory = creatingCustomSubcategory
    ? customSubcategoryInput.trim()
    : subcategory.trim();

  const handleSelectCategory = (nextCat: string) => {
    setCreatingCustomCategory(false);
    setCategory(nextCat);
    const catObj = categories.find((c) => c.name === nextCat);
    setSubcategory(catObj?.subcategories[0] || '');
    setCreatingCustomSubcategory(false);
    const nextPreset = getCategoryFormPreset(nextCat);
    setUnit(nextPreset.defaultUnit);
    setError(null);
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setMediaError(null);

    const remainingSlots = MAX_MEDIA_ITEMS_PER_LISTING - uploads.length;
    if (remainingSlots <= 0) {
      setMediaError(
        isHi
          ? `एक पोस्ट में अधिकतम ${MAX_MEDIA_ITEMS_PER_LISTING} फ़ोटो/वीडियो जोड़े जा सकते हैं।`
          : `You can attach up to ${MAX_MEDIA_ITEMS_PER_LISTING} photos or videos per post.`
      );
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setMediaBusy(true);
    const added: PreparedMediaUpload[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const prepared = await prepareMediaFile(file);
        added.push(prepared);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Could not process "${file.name}".`
        );
      }
    }

    if (added.length > 0) {
      setUploads((prev) => [...prev, ...added]);
    }
    if (errors.length > 0) {
      setMediaError(errors[0]);
    }
    setMediaBusy(false);

    if (photoInputRef.current) photoInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  };

  const handleRemoveMedia = (id: string) => {
    setUploads((prev) => {
      const target = prev.find((u) => u.item.id === id);
      if (target && target.item.kind === 'video' && target.item.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.item.url);
      }
      return prev.filter((u) => u.item.id !== id);
    });
  };

  const validateStep = (targetStep: PostStep): string | null => {
    if (targetStep === 0) {
      if (!resolvedCategory || resolvedCategory.length < 2) {
        return isHi
          ? 'कृपया एक श्रेणी चुनें या अपनी नई श्रेणी का नाम लिखें।'
          : 'Please choose a category or type your custom category name.';
      }
    }
    if (targetStep === 1) {
      if (title.trim().length < 4) {
        return isHi
          ? isNeed
            ? 'कृपया लिखें कि आपको क्या चाहिए (कम से कम 4 अक्षर)।'
            : 'कृपया लिखें कि आप क्या सेवा/उत्पाद देते हैं (कम से कम 4 अक्षर)।'
          : isNeed
            ? 'Please tell us what you need (at least 4 characters).'
            : 'Please tell us what you provide (at least 4 characters).';
      }
      if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
        return isHi
          ? 'कृपया सही मात्रा दर्ज करें (0 से अधिक)।'
          : 'Please enter a valid quantity greater than 0.';
      }
    }
    if (targetStep === 3) {
      if (!Number.isFinite(computedUnitPi) || computedUnitPi <= 0) {
        return isHi
          ? isNeed
            ? 'कृपया अपना Pi (π) बजट दर्ज करें।'
            : 'कृपया अपनी Pi (π) कीमत दर्ज करें।'
          : isNeed
            ? 'Please enter your Pi (π) budget (greater than 0).'
            : 'Please enter your Pi (π) price (greater than 0).';
      }
    }
    if (targetStep === 4) {
      if (location.trim().length < 2) {
        return isHi
          ? 'कृपया अपना शहर, इलाका या स्थान दर्ज करें।'
          : 'Please enter your city, area, or service location.';
      }
    }
    return null;
  };

  const handleNextStep = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    if (step < 5) {
      setStep((s) => (s + 1) as PostStep);
    }
  };

  const handlePrevStep = () => {
    setError(null);
    if (step > 0) {
      setStep((s) => (s - 1) as PostStep);
    }
  };

  const handleJumpToStep = (target: PostStep) => {
    if (target <= step) {
      setError(null);
      setStep(target);
      return;
    }
    // Validate sequential steps up to target
    for (let s = step; s < target; s += 1) {
      const err = validateStep(s as PostStep);
      if (err) {
        setError(err);
        setStep(s as PostStep);
        return;
      }
    }
    setError(null);
    setStep(target);
  };

  const handlePublish = () => {
    for (const s of [0, 1, 3, 4] as PostStep[]) {
      const err = validateStep(s);
      if (err) {
        setError(err);
        setStep(s);
        return;
      }
    }

    const finalDescription =
      description.trim() ||
      (isNeed
        ? `${title.trim()} — ${qtyNum} ${unit.trim() || 'units'} needed in ${location.trim()}.`
        : `${title.trim()} — ${qtyNum} ${unit.trim() || 'units'} available in ${location.trim()}.`);

    const safetyText = [
      title,
      finalDescription,
      specifications,
      resolvedCategory,
      resolvedSubcategory,
      location,
    ]
      .filter(Boolean)
      .join(' ');
    const safetyCheck = checkProhibitedContent(safetyText, language);
    if (!safetyCheck.allowed) {
      setError(
        safetyCheck.reason ||
          'This post contains restricted content or sensitive wallet secrets.'
      );
      return;
    }

    if (creatingCustomCategory || creatingCustomSubcategory) {
      onAddCustomCategory(resolvedCategory, resolvedSubcategory || undefined);
    }

    onSubmit({
      type,
      title: title.trim(),
      description: finalDescription,
      category: resolvedCategory,
      subcategory: resolvedSubcategory || 'General',
      quantity: qtyNum,
      unit: unit.trim() || formPreset.defaultUnit,
      currency: 'PI',
      pricePi: computedUnitPi,
      labourCost: !isNeed && quotationMode === 'quotation' ? labourNum : undefined,
      materialCost: !isNeed && quotationMode === 'quotation' ? materialNum : undefined,
      taxRate: !isNeed ? taxNum : 0,
      quotationMode: !isNeed ? quotationMode : 'fixed',
      specifications: specifications.trim(),
      location: location.trim(),
      availability: availability.trim() || AVAILABILITY_PRESETS[0],
      marketType,
      tradeScope,
      media: uploads.length > 0 ? uploads.map((u) => u.item) : undefined,
      mediaUploads: uploads.length > 0 ? uploads : undefined,
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-listing-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4"
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div className="relative z-10 w-full sm:max-w-2xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141020] text-[#F4F1FA] shadow-2xl overflow-hidden">
        {/* Mobile drag handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <span className="h-1 w-10 rounded-full bg-white/20" aria-hidden="true" />
        </div>

        {/* Sticky Sheet Header + 6-Step Progress Bar */}
        <div className="shrink-0 bg-[#141020] px-4 sm:px-6 pt-3 pb-3.5 border-b border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[11px] font-bold tracking-wider uppercase ${
                    isNeed ? 'text-[#C4B5FD]' : 'text-[#F6CA65]'
                  }`}
                >
                  {isNeed
                    ? isHi
                      ? 'खरीदार फॉर्म · NEED'
                      : 'Customer Form · NEED'
                    : isHi
                      ? 'विक्रेता फॉर्म · OFFER'
                      : 'Seller Form · OFFER'}
                </span>
                <span className="text-xs text-[#8E84A9]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono text-xs text-[#9E94BA] tabular-nums">
                  {step + 1} / {STEPS.length}
                </span>
              </div>
              <h2
                id="create-listing-title"
                className="font-display text-lg sm:text-xl font-bold text-white truncate"
              >
                {step === 0 && (isHi ? 'NEED या OFFER चुनें' : 'Choose NEED or OFFER')}
                {step === 1 &&
                  (isNeed
                    ? isHi
                      ? 'आपको क्या चाहिए?'
                      : 'What do you need?'
                    : isHi
                      ? 'आप क्या प्रदान करते हैं?'
                      : 'What do you provide?')}
                {step === 2 && (isHi ? 'फ़ोटो और वीडियो जोड़ें' : 'Add Photos & Videos')}
                {step === 3 &&
                  (isNeed
                    ? isHi
                      ? 'अपना Pi (π) बजट दर्ज करें'
                      : 'Set Your Pi (π) Budget'
                    : isHi
                      ? 'अपनी Pi (π) कीमत दर्ज करें'
                      : 'Set Your Pi (π) Price')}
                {step === 4 && (isHi ? 'स्थान और उपलब्धता' : 'Location & Availability')}
                {step === 5 && (isHi ? 'समीक्षा करें और पोस्ट करें' : 'Review & Post Now')}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close post form"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.06] shrink-0 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 6-Step Guided Flow Strip */}
          <nav
            aria-label="Posting steps"
            className="grid grid-cols-6 gap-1 sm:gap-1.5"
          >
            {STEPS.map((s) => {
              const isCurrent = s.index === step;
              const isCompleted = s.index < step;
              return (
                <button
                  key={s.index}
                  type="button"
                  onClick={() => handleJumpToStep(s.index)}
                  className="group flex flex-col items-start gap-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#A78BFA]"
                >
                  <div
                    className={`h-1.5 w-full rounded-full transition-colors ${
                      isCurrent
                        ? isNeed
                          ? 'bg-[#7C3AED]'
                          : 'bg-[#E8B143]'
                        : isCompleted
                          ? 'bg-emerald-400/80'
                          : 'bg-white/12 group-hover:bg-white/25'
                    }`}
                  />
                  <span
                    className={`text-[10px] sm:text-[11px] font-medium truncate w-full ${
                      isCurrent
                        ? 'text-white'
                        : isCompleted
                          ? 'text-emerald-300'
                          : 'text-[#857BA1]'
                    }`}
                  >
                    {isHi ? s.hi : s.en}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Scrollable Step Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5"
        >
          {/* STEP 0: NEED / OFFER + CATEGORY SELECTION */}
          {step === 0 && (
            <div className="space-y-5">
              {/* Two Distinct Visual Cards: NEED vs OFFER */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Post type">
                <button
                  type="button"
                  role="radio"
                  aria-checked={isNeed}
                  onClick={() => {
                    setType('NEED');
                    setError(null);
                  }}
                  className={`min-h-[84px] p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    isNeed
                      ? 'border-[#7C3AED] bg-[#22173B] shadow-[0_0_24px_rgba(124,58,237,0.22)]'
                      : 'border-white/10 bg-[#0B0812] hover:border-white/25'
                  }`}
                >
                  <span
                    className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isNeed
                        ? 'bg-[#7C3AED] text-white'
                        : 'bg-white/[0.06] text-[#A89FC2]'
                    }`}
                  >
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {isHi ? 'मुझे चाहिए (NEED)' : 'I NEED (Customer)'}
                      </span>
                      {isNeed && <Check className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />}
                    </div>
                    <p className="text-xs text-[#B4ABD0] mt-1 leading-relaxed">
                      {isHi
                        ? 'आपकी ज़रूरत, मात्रा, स्थान और Pi बजट पोस्ट करें।'
                        : 'Ask for what you need, quantity, location & your Pi budget.'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={!isNeed}
                  onClick={() => {
                    setType('OFFER');
                    setError(null);
                  }}
                  className={`min-h-[84px] p-4 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    !isNeed
                      ? 'border-[#E8B143] bg-[#241C14] shadow-[0_0_24px_rgba(232,177,67,0.18)]'
                      : 'border-white/10 bg-[#0B0812] hover:border-white/25'
                  }`}
                >
                  <span
                    className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                      !isNeed
                        ? 'bg-[#E8B143] text-[#0B0812]'
                        : 'bg-white/[0.06] text-[#A89FC2]'
                    }`}
                  >
                    <Package className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {isHi ? 'मैं देता हूँ (OFFER)' : 'I OFFER (Seller)'}
                      </span>
                      {!isNeed && <Check className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />}
                    </div>
                    <p className="text-xs text-[#B4ABD0] mt-1 leading-relaxed">
                      {isHi
                        ? 'अपना उत्पाद/सेवा, Pi कीमत, मात्रा और स्थान पोस्ट करें।'
                        : 'List what you provide, your Pi price, quantity & location.'}
                    </p>
                  </div>
                </button>
              </div>

              {/* Category Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#E5E0F5]">
                    {isHi ? 'श्रेणी चुनें (A–Z)' : 'Choose Category (A–Z)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingCustomCategory((v) => !v);
                      setError(null);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#F6CA65] hover:bg-white/[0.05] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {creatingCustomCategory
                        ? isHi
                          ? 'लिस्ट से चुनें'
                          : 'Pick from list'
                        : isHi
                          ? 'नई श्रेणी बनाएँ'
                          : 'Custom Category'}
                    </span>
                  </button>
                </div>

                {creatingCustomCategory ? (
                  <input
                    type="text"
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                    placeholder={
                      isHi
                        ? 'अपनी श्रेणी का नाम लिखें (उदा., टेलरिंग, डेयरी, प्रिंटिंग)…'
                        : 'Type any custom category (e.g., Tailoring, Drone Spraying, Printing)…'
                    }
                    maxLength={80}
                    className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0B0812] border border-[#E8B143]/50 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#E8B143]"
                  />
                ) : (
                  <>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#857BA1]"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={categorySearch}
                        onChange={(e) => setCategorySearch(e.target.value)}
                        placeholder={
                          isHi
                            ? 'श्रेणी खोजें (घरेलू मरम्मत, खेती, निर्माण, वेल्डिंग)…'
                            : 'Search category (Home Repairs, Farming, Construction, Welding)…'
                        }
                        className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-[#0B0812] border border-white/10 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED]"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-0.5">
                      {filteredCategories.map((cat) => {
                        const active = category === cat.name;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => handleSelectCategory(cat.name)}
                            className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? isNeed
                                  ? 'border-[#7C3AED] bg-[#22173B] text-white'
                                  : 'border-[#E8B143] bg-[#241C14] text-[#FFF2CC]'
                                : 'border-white/[0.08] bg-[#0B0812] text-[#C7BFE0] hover:border-white/25 hover:text-white'
                            }`}
                          >
                            <span className="block text-xs font-semibold leading-snug">
                              {cat.shortName}
                            </span>
                            <span className="block text-[10px] text-[#8E84A9] truncate mt-0.5">
                              {cat.subcategories[0] || cat.summary}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Subcategory Quick Selector */}
                {!creatingCustomCategory && selectedCategoryObj && (
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="listing-subcat" className="text-xs font-medium text-[#C7BFE0]">
                        {isHi ? 'उप-श्रेणी (वैकल्पिक)' : 'Subcategory'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setCreatingCustomSubcategory((v) => !v)}
                        className="text-xs text-[#C4B5FD] hover:text-white cursor-pointer"
                      >
                        {creatingCustomSubcategory
                          ? isHi
                            ? 'सूची से चुनें'
                            : 'Choose from list'
                          : isHi
                            ? '+ कस्टम लिखें'
                            : '+ Custom'}
                      </button>
                    </div>
                    {creatingCustomSubcategory ? (
                      <input
                        id="listing-subcat"
                        type="text"
                        value={customSubcategoryInput}
                        onChange={(e) => setCustomSubcategoryInput(e.target.value)}
                        placeholder={
                          isHi ? 'अपनी उप-श्रेणी लिखें…' : 'Type specific service or product type…'
                        }
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/15 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED]"
                      />
                    ) : (
                      <select
                        id="listing-subcat"
                        value={subcategory}
                        onChange={(e) => setSubcategory(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                      >
                        {selectedCategoryObj.subcategories.map((sub) => (
                          <option key={sub} value={sub} className="bg-[#141020]">
                            {sub}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 1: CATEGORY-BASED DETAILS (SEPARATE NEED vs OFFER FORM) */}
          {step === 1 && (
            <div className="space-y-4">
              {/* Category Context Bar */}
              <div
                className={`rounded-xl px-3.5 py-2.5 border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  isNeed
                    ? 'border-[#7C3AED]/35 bg-[#1D1530] text-[#D8D2E9]'
                    : 'border-[#E8B143]/35 bg-[#211A14] text-[#F6E2B3]'
                }`}
              >
                <span>
                  <strong className="text-white">{isNeed ? 'NEED' : 'OFFER'}</strong> ·{' '}
                  {resolvedCategory}
                  {resolvedSubcategory ? ` / ${resolvedSubcategory}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setStep(0)}
                  className="text-[#F6CA65] hover:underline font-medium cursor-pointer"
                >
                  {isHi ? 'बदलें' : 'Change'}
                </button>
              </div>

              {/* Title: What Customer Needs / What Seller Provides */}
              <div>
                <label
                  htmlFor="step-title"
                  className="block text-sm font-semibold text-white mb-1.5"
                >
                  {formCopy.titleLabel} <span className="text-[#E8B143]">*</span>
                </label>
                <input
                  id="step-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={formCopy.titlePlaceholder}
                  maxLength={120}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0B0812] border border-white/15 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>

              {/* Quantity & Smart Category Unit Selector */}
              <div className="space-y-2.5">
                <label
                  htmlFor="step-quantity"
                  className="block text-sm font-semibold text-white"
                >
                  {formCopy.quantityLabel} <span className="text-[#E8B143]">*</span>
                </label>
                <div className="grid grid-cols-5 gap-2.5">
                  <input
                    id="step-quantity"
                    type="number"
                    min="0.01"
                    step="any"
                    inputMode="decimal"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="1"
                    className="col-span-2 min-h-[48px] px-4 py-3 rounded-xl bg-[#0B0812] border border-white/15 text-base font-mono text-white focus:outline-none focus:border-[#7C3AED]"
                  />
                  <input
                    id="step-unit"
                    type="text"
                    list="pionyx-units-list"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder={formPreset.defaultUnit}
                    aria-label="Unit"
                    className="col-span-3 min-h-[48px] px-4 py-3 rounded-xl bg-[#0B0812] border border-white/15 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED]"
                  />
                  <datalist id="pionyx-units-list">
                    {QUANTITY_UNIT_SUGGESTIONS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                {/* Quick-tap category unit suggestions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {formPreset.suggestedUnits.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnit(u)}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        unit === u
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-[#0B0812] border border-white/10 text-[#A89FC2] hover:text-white'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="step-desc"
                  className="block text-sm font-semibold text-white mb-1.5"
                >
                  {formCopy.detailsLabel}
                </label>
                <textarea
                  id="step-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={formCopy.detailsPlaceholder}
                  maxLength={700}
                  className="w-full px-4 py-3 rounded-xl bg-[#0B0812] border border-white/15 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED] resize-none"
                />
              </div>

              {/* Optional Specifications */}
              <div>
                <label
                  htmlFor="step-specs"
                  className="block text-xs font-medium text-[#C7BFE0] mb-1.5"
                >
                  {formCopy.specsLabel}
                </label>
                <input
                  id="step-specs"
                  type="text"
                  value={specifications}
                  onChange={(e) => setSpecifications(e.target.value)}
                  placeholder={formCopy.specsPlaceholder}
                  maxLength={240}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            </div>
          )}

          {/* STEP 2: PHOTO & VIDEO UPLOADER */}
          {step === 2 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-dashed border-white/20 bg-[#0B0812] p-5 text-center space-y-4">
                <div className="mx-auto h-12 w-12 rounded-2xl bg-[#1E1730] border border-[#E8B143]/30 flex items-center justify-center text-[#F6CA65]">
                  <Camera className="h-6 w-6" aria-hidden="true" />
                </div>

                <div className="space-y-1">
                  <p className="font-display text-base font-semibold text-white">
                    {isHi
                      ? 'अपनी पोस्ट के लिए फ़ोटो या वीडियो अपलोड करें'
                      : 'Upload Photos & Videos for Your Post'}
                  </p>
                  <p className="text-xs text-[#A89FC2] max-w-md mx-auto leading-relaxed">
                    {isNeed
                      ? isHi
                        ? 'सैंपल फ़ोटो, साइट वीडियो या रेफ़रेंस इमेज जोड़ें ताकि विक्रेता सही कीमत दे सकें।'
                        : 'Add reference photos or a short site video so sellers understand your exact need.'
                      : isHi
                        ? 'अपने उत्पाद, वर्कशॉप या काम के फ़ोटो और वीडियो दिखाएँ — ग्राहकों का भरोसा बढ़ता है।'
                        : 'Showcase real photos or short videos of your product, shop, or completed work.'}
                  </p>
                </div>

                {/* Hidden File Inputs */}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                  className="hidden"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  multiple
                  onChange={(e) => void handleFilesSelected(e.target.files)}
                  className="hidden"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={mediaBusy || uploads.length >= MAX_MEDIA_ITEMS_PER_LISTING}
                    onClick={() => photoInputRef.current?.click()}
                    className="min-h-[48px] px-4 py-3 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>{isHi ? 'फ़ोटो चुनें / कैमरा' : 'Add Photos'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={mediaBusy || uploads.length >= MAX_MEDIA_ITEMS_PER_LISTING}
                    onClick={() => videoInputRef.current?.click()}
                    className="min-h-[48px] px-4 py-3 rounded-xl border border-[#E8B143]/45 bg-[#1B152B] hover:bg-[#261D3D] disabled:opacity-50 text-[#F6CA65] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Film className="h-4 w-4" aria-hidden="true" />
                    <span>{isHi ? 'वीडियो चुनें / रिकॉर्ड करें' : 'Add Video'}</span>
                  </button>
                </div>

                <p className="text-[11px] text-[#857BA1]">
                  {isHi
                    ? `अधिकतम ${MAX_MEDIA_ITEMS_PER_LISTING} फ़ाइलें · फ़ोटो 10 MB तक · वीडियो 50 MB तक · वैकल्पिक`
                    : `Up to ${MAX_MEDIA_ITEMS_PER_LISTING} files · Photos up to 10 MB · Videos up to 50 MB · Optional`}
                </p>
              </div>

              {mediaBusy && (
                <p className="text-xs text-[#C4B5FD] text-center">
                  {isHi ? 'मीडिया तैयार किया जा रहा है…' : 'Optimizing your photo/video…'}
                </p>
              )}

              {mediaError && (
                <div
                  role="alert"
                  className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-4 py-3 text-xs text-amber-200 flex items-start gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B143]" aria-hidden="true" />
                  <span>{mediaError}</span>
                </div>
              )}

              {/* Uploaded Previews Grid */}
              {uploads.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#C7BFE0]">
                    {isHi
                      ? `जोड़ी गई फ़ाइलें (${uploads.length}/${MAX_MEDIA_ITEMS_PER_LISTING})`
                      : `Attached Media (${uploads.length}/${MAX_MEDIA_ITEMS_PER_LISTING})`}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {uploads.map((u) => (
                      <div
                        key={u.item.id}
                        className="relative group rounded-xl overflow-hidden border border-white/12 bg-[#0B0812]"
                      >
                        <div className="aspect-[4/3] w-full bg-black relative">
                          {u.item.kind === 'image' ? (
                            <img
                              src={u.item.url}
                              alt={u.item.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <video
                              src={u.item.url}
                              poster={u.item.posterUrl}
                              muted
                              playsInline
                              controls
                              className="h-full w-full object-cover"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveMedia(u.item.id)}
                            aria-label={`Remove ${u.item.name}`}
                            className="absolute top-2 right-2 h-8 w-8 rounded-lg bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="px-2.5 py-1.5 flex items-center justify-between gap-1 text-[11px] text-[#A89FC2]">
                          <span className="truncate">
                            {u.item.kind === 'video' ? 'Video' : 'Photo'}
                          </span>
                          <span className="font-mono shrink-0">
                            {formatFileSize(u.item.sizeBytes)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: CUSTOM PI PRICE OR BUDGET */}
          {step === 3 && (
            <div className="space-y-4">
              {/* Pi-Only Badge */}
              <div className="rounded-xl border border-[#E8B143]/30 bg-[#1B152B] px-4 py-3 text-xs text-[#E5E0F5] flex items-center justify-between gap-2">
                <span>
                  <strong className="text-[#F6CA65]">Pi (π) Only</strong> ·{' '}
                  {isHi
                    ? 'अपनी Pi कीमत या बजट स्वयं दर्ज करें'
                    : 'Enter your own Pi price or budget freely'}
                </span>
                <span className="font-mono text-[#F6CA65] shrink-0">Pi Testnet</span>
              </div>

              {/* Price Basis Selector (Per Unit vs Total) for simple entry */}
              {(isNeed || quotationMode === 'fixed') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="step-price-pi"
                      className="text-sm font-semibold text-white"
                    >
                      {formCopy.priceLabel} <span className="text-[#E8B143]">*</span>
                    </label>
                    {qtyNum > 1 && (
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0812] border border-white/10">
                        <button
                          type="button"
                          onClick={() => setPriceBasis('unit')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                            priceBasis === 'unit'
                              ? 'bg-[#7C3AED] text-white'
                              : 'text-[#A89FC2] hover:text-white'
                          }`}
                        >
                          {isHi ? `प्रति ${unit}` : `Per ${unit}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPriceBasis('total')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                            priceBasis === 'total'
                              ? 'bg-[#7C3AED] text-white'
                              : 'text-[#A89FC2] hover:text-white'
                          }`}
                        >
                          {isHi ? 'कुल राशि' : 'Total'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-xl font-bold text-[#F6CA65]"
                    >
                      π
                    </span>
                    <input
                      id="step-price-pi"
                      type="number"
                      min="0.01"
                      step="any"
                      inputMode="decimal"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      placeholder={isNeed ? 'e.g., 25' : 'e.g., 30'}
                      className="w-full min-h-[56px] pl-11 pr-20 py-3 rounded-xl bg-[#0B0812] border border-[#E8B143]/40 text-xl font-mono font-semibold text-white placeholder:text-[#6E648B] focus:outline-none focus:border-[#E8B143]"
                    />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#A89FC2]">
                      Pi {priceBasis === 'unit' ? `/ ${unit}` : 'Total'}
                    </span>
                  </div>

                  <p className="text-xs text-[#A89FC2]">{formCopy.priceHint}</p>
                </div>
              )}

              {/* Optional Itemized Quotation toggle for OFFER posts */}
              {!isNeed && (
                <div className="rounded-2xl border border-white/10 bg-[#0B0812] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-white">
                        {isHi
                          ? 'विस्तृत कोटेशन (लेबर + मटेरियल + टैक्स)?'
                          : 'Want an Itemized Quote (Labour + Material)?'}
                      </p>
                      <p className="text-[11px] text-[#8E84A9]">
                        {isHi
                          ? 'निर्माण, मरम्मत और फैब्रिकेशन कार्य के लिए उपयोगी (वैकल्पिक)'
                          : 'Optional for construction, repair, and fabrication work'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setQuotationMode((m) => (m === 'fixed' ? 'quotation' : 'fixed'))
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        quotationMode === 'quotation'
                          ? 'bg-[#E8B143] text-[#0B0812]'
                          : 'bg-[#1B152B] text-[#E5E0F5] border border-white/12'
                      }`}
                    >
                      {quotationMode === 'quotation'
                        ? isHi
                          ? 'सामान्य कीमत'
                          : 'Simple Price'
                        : isHi
                          ? 'कोटेशन मोड'
                          : 'Itemize'}
                    </button>
                  </div>

                  {quotationMode === 'quotation' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/[0.07]">
                      <div>
                        <label className="block text-[11px] text-[#A89FC2] mb-1">
                          {isHi ? `लेबर (π / ${unit})` : `Labour (π / ${unit})`}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={labourCost}
                          onChange={(e) => setLabourCost(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#141020] border border-white/12 text-sm font-mono text-white focus:outline-none focus:border-[#E8B143]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#A89FC2] mb-1">
                          {isHi ? `मटेरियल (π / ${unit})` : `Material (π / ${unit})`}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={materialCost}
                          onChange={(e) => setMaterialCost(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#141020] border border-white/12 text-sm font-mono text-white focus:outline-none focus:border-[#E8B143]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#A89FC2] mb-1">
                          {isHi ? 'टैक्स % (वैकल्पिक)' : 'Tax % (optional)'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="50"
                          step="any"
                          inputMode="decimal"
                          value={taxRate}
                          onChange={(e) => setTaxRate(e.target.value)}
                          placeholder="0"
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-[#141020] border border-white/12 text-sm font-mono text-white focus:outline-none focus:border-[#E8B143]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live Calculation Summary Card */}
              <div className="rounded-2xl border border-white/10 bg-[#0B0812] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between text-[#C7BFE0]">
                  <span>
                    {qtyNum} {unit} × {formatPi(computedUnitPi)}
                  </span>
                  <span className="font-mono text-white tabular-nums">
                    {formatPi(subtotalPi)}
                  </span>
                </div>
                {!isNeed && taxAmountPi > 0 && (
                  <div className="flex items-center justify-between text-[#A89FC2]">
                    <span>Tax ({taxNum}%)</span>
                    <span className="font-mono tabular-nums">{formatPi(taxAmountPi)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between">
                  <span className="font-semibold text-white">
                    {isNeed
                      ? isHi
                        ? 'कुल Pi बजट'
                        : 'Total Pi Budget'
                      : isHi
                        ? 'कुल Pi मूल्य'
                        : 'Total Pi Value'}
                  </span>
                  <span className="font-mono text-lg font-bold text-[#F6CA65] tabular-nums">
                    {formatPi(grossTotalPi)}
                  </span>
                </div>
                <p className="text-[11px] text-[#8E84A9] pt-1">
                  {isNeed
                    ? isHi
                      ? 'खरीदार के लिए 0% प्लेटफ़ॉर्म शुल्क — कोई छिपा शुल्क नहीं।'
                      : 'Buyers pay 0% platform fee — zero hidden charges.'
                    : isHi
                      ? `2% विक्रेता शुल्क (${formatPi(sellerFeePreviewPi)}) केवल पूर्ण पुष्टि ऑर्डर पर · शुद्ध प्राप्ति ${formatPi(sellerNetPreviewPi)}`
                      : `2% seller service fee (${formatPi(sellerFeePreviewPi)}) applies only on confirmed completed orders · Net ${formatPi(sellerNetPreviewPi)}`}
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: LOCATION & REACH */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="step-location"
                  className="block text-sm font-semibold text-white mb-1.5"
                >
                  {isHi ? 'शहर / इलाका / स्थान' : 'Location (City, Area, State / Country)'}{' '}
                  <span className="text-[#E8B143]">*</span>
                </label>
                <div className="relative">
                  <MapPin
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#F6CA65]"
                    aria-hidden="true"
                  />
                  <input
                    id="step-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={formCopy.locationPlaceholder}
                    maxLength={120}
                    className="w-full min-h-[48px] pl-10 pr-4 py-3 rounded-xl bg-[#0B0812] border border-white/15 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED]"
                  />
                </div>
              </div>

              {/* Trade Reach quick buttons */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#C7BFE0]">
                  {isHi ? 'व्यापार क्षेत्र (Trade Reach)' : 'Trade Reach'}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {TRADE_SCOPES.map((scope) => (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => setTradeScope(scope)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        tradeScope === scope
                          ? 'border-[#E8B143] bg-[#241C14] text-[#F6CA65]'
                          : 'border-white/10 bg-[#0B0812] text-[#A89FC2] hover:text-white'
                      }`}
                    >
                      {scope}
                    </button>
                  ))}
                </div>
              </div>

              {/* Market Scale & Availability */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="step-market"
                    className="block text-xs font-semibold text-[#C7BFE0] mb-1.5"
                  >
                    {isHi ? 'व्यापार स्तर (Scale)' : 'Market Scale'}
                  </label>
                  <select
                    id="step-market"
                    value={marketType}
                    onChange={(e) => setMarketType(e.target.value as MarketType)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                  >
                    {MARKET_TYPES.map((m) => (
                      <option key={m} value={m} className="bg-[#141020]">
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="step-avail"
                    className="block text-xs font-semibold text-[#C7BFE0] mb-1.5"
                  >
                    {isNeed
                      ? isHi
                        ? 'कब तक चाहिए?'
                        : 'When do you need it?'
                      : isHi
                        ? 'कब उपलब्ध है?'
                        : 'Availability'}
                  </label>
                  <select
                    id="step-avail"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0812] border border-white/12 text-sm text-white focus:outline-none focus:border-[#7C3AED]"
                  >
                    {AVAILABILITY_PRESETS.map((a) => (
                      <option key={a} value={a} className="bg-[#141020]">
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: REVIEW & POST NOW */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/12 bg-[#0B0812] p-4 sm:p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#C4B5FD]">
                      {isNeed ? 'NEED' : 'OFFER'} · {resolvedCategory}
                      {resolvedSubcategory ? ` / ${resolvedSubcategory}` : ''}
                    </p>
                    <h3 className="font-display text-lg font-bold text-white mt-1">
                      {title.trim()}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs text-[#F6CA65] hover:underline shrink-0 cursor-pointer"
                  >
                    {isHi ? 'संपादित करें' : 'Edit'}
                  </button>
                </div>

                {description.trim() && (
                  <p className="text-sm text-[#B4ABD0] leading-relaxed">
                    {description.trim()}
                  </p>
                )}

                {/* Attached Media Preview Strip */}
                {uploads.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
                    {uploads.map((u) => (
                      <div
                        key={u.item.id}
                        className="aspect-square rounded-xl overflow-hidden border border-white/10 bg-black relative"
                      >
                        {u.item.kind === 'image' ? (
                          <img
                            src={u.item.url}
                            alt={u.item.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <>
                            {u.item.posterUrl ? (
                              <img
                                src={u.item.posterUrl}
                                alt={u.item.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="h-full w-full flex items-center justify-center bg-[#1B152B] text-[#F6CA65]">
                                <Film className="h-5 w-5" />
                              </div>
                            )}
                            <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-semibold text-white">
                              VIDEO
                            </span>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Key Details Grid */}
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/[0.08] text-xs">
                  <div>
                    <span className="block text-[#8E84A9]">
                      {isHi ? 'मात्रा' : 'Quantity'}
                    </span>
                    <span className="font-mono text-sm font-semibold text-white">
                      {qtyNum} {unit}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#8E84A9]">
                      {isNeed
                        ? isHi
                          ? 'आपका Pi बजट'
                          : 'Your Pi Budget'
                        : isHi
                          ? 'आपकी Pi कीमत'
                          : 'Your Pi Price'}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#F6CA65]">
                      {formatPi(computedUnitPi)} / {unit}
                    </span>
                    {qtyNum > 1 && (
                      <span className="block font-mono text-[11px] text-[#A89FC2]">
                        Total {formatPi(grossTotalPi)}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="block text-[#8E84A9]">
                      {isHi ? 'स्थान' : 'Location'}
                    </span>
                    <span className="text-sm text-white">{location.trim()}</span>
                  </div>
                  <div>
                    <span className="block text-[#8E84A9]">
                      {isHi ? 'उपलब्धता और पहुँच' : 'Timeline & Reach'}
                    </span>
                    <span className="text-sm text-white">
                      {availability} · {tradeScope}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/20 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 shrink-0 mt-0.5 text-[#F6CA65]" aria-hidden="true" />
                <span>
                  {piUser
                    ? isHi
                      ? `@${piUser.username} के रूप में प्रकाशित होगा · स्मार्ट मैचिंग तुरंत चालू होगी।`
                      : `Publishing as @${piUser.username} · Instant Two-Way Smart Matching activates immediately.`
                    : isHi
                      ? 'प्रीव्यू मोड में प्रकाशित होगा · क्लाउड सिंक व Pi भुगतान के लिए Account में साइन इन करें।'
                      : 'Publishing in preview mode · Sign in from Account for Cloud DB sync & Pi Testnet payments.'}
                </span>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-amber-400/35 bg-amber-950/35 px-4 py-3 text-xs text-amber-200 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#E8B143]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Sticky Thumb-Zone Footer Controls */}
        <div className="shrink-0 bg-[#141020]/95 backdrop-blur-md px-4 sm:px-6 py-3.5 border-t border-white/[0.08] flex items-center justify-between gap-3">
          {step === 0 ? (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-white/12 text-sm font-medium text-[#C7BFE0] hover:text-white transition-colors cursor-pointer"
            >
              {isHi ? 'रद्द करें' : 'Cancel'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrevStep}
              className="min-h-[48px] px-4 rounded-xl border border-white/12 bg-[#1B152B] hover:bg-[#261D3D] text-sm font-medium text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{isHi ? 'पीछे' : 'Back'}</span>
            </button>
          )}

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className={`flex-1 sm:flex-none sm:min-w-[190px] min-h-[48px] px-5 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer ${
                isNeed
                  ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                  : 'bg-[#E8B143] hover:bg-[#F0BE55] text-[#0B0812]'
              }`}
            >
              <span>
                {step === 2 && uploads.length === 0
                  ? isHi
                    ? 'छोड़ें / आगे बढ़ें'
                    : 'Skip / Next'
                  : isHi
                    ? 'आगे बढ़ें'
                    : 'Continue'}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePublish}
              className="flex-1 sm:flex-none sm:min-w-[210px] min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#6D28D9] hover:from-[#8B5CF6] hover:to-[#7C3AED] active:scale-[0.98] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-[#7C3AED]/25 transition-all cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4 text-[#F6CA65]" aria-hidden="true" />
              <span>
                {isHi
                  ? isNeed
                    ? 'अभी NEED पोस्ट करें'
                    : 'अभी OFFER पोस्ट करें'
                  : isNeed
                    ? 'Post NEED Now'
                    : 'Post OFFER Now'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
