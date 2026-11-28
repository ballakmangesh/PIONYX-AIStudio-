import { useMemo, useState } from 'react';
import {
  Search,
  ArrowUpRight,
  GitCompareArrows,
  Plus,
  Layers,
  X,
  Play,
  Image as ImageIcon,
  Film,
  ChevronLeft,
  ChevronRight,
  MapPin,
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
  type MatchRecord,
  type TradeScope,
  type TrustProfile,
} from '../types/pionyx';
import { formatPi } from '../lib/piSdk';
import { t } from '../lib/i18n';

interface ListingFeedProps {
  mode: ListingType;
  language: IntroLanguage;
  listings: Listing[];
  matches: MatchRecord[];
  categories: CategoryDefinition[];
  trustProfiles: TrustProfile[];
  onCreatePrefilled: (type: ListingType, preset?: Partial<Listing>) => void;
  onInspectMatchesForListing: (listingId: string) => void;
}

type SortOption = 'newest' | 'price_asc' | 'price_desc';

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function ListingFeed({
  mode,
  language,
  listings,
  matches,
  categories,
  trustProfiles,
  onCreatePrefilled,
  onInspectMatchesForListing,
}: ListingFeedProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedScope, setSelectedScope] = useState<TradeScope | 'All'>('All');
  const [selectedMarket, setSelectedMarket] = useState<MarketType | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    title: string;
    items: ListingMediaItem[];
    index: number;
  } | null>(null);

  const trustMap = useMemo(() => {
    const map = new Map<string, TrustProfile>();
    trustProfiles.forEach((p) => map.set(p.username, p));
    return map;
  }, [trustProfiles]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return listings
      .filter((item) => item.type === mode)
      .filter((item) => selectedCategory === 'All' || item.category === selectedCategory)
      .filter((item) => selectedScope === 'All' || item.tradeScope === selectedScope)
      .filter((item) => selectedMarket === 'All' || item.marketType === selectedMarket)
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.subcategory.toLowerCase().includes(q) ||
          item.specifications.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          item.availability.toLowerCase().includes(q) ||
          item.marketType.toLowerCase().includes(q) ||
          item.tradeScope.toLowerCase().includes(q) ||
          item.authorUsername.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.pricePi - b.pricePi;
        if (sortBy === 'price_desc') return b.pricePi - a.pricePi;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [
    listings,
    mode,
    selectedCategory,
    selectedScope,
    selectedMarket,
    searchQuery,
    sortBy,
  ]);

  const matchCountByListing = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of matches) {
      if (m.status === 'cancelled') continue;
      counts.set(m.needListingId, (counts.get(m.needListingId) || 0) + 1);
      counts.set(m.offerListingId, (counts.get(m.offerListingId) || 0) + 1);
    }
    return counts;
  }, [matches]);

  const isNeed = mode === 'NEED';
  const isHi = language === 'hi';
  const oppositeType: ListingType = isNeed ? 'OFFER' : 'NEED';
  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedScope !== 'All' ||
    selectedMarket !== 'All' ||
    searchQuery.trim().length > 0;

  return (
    <section aria-labelledby="feed-heading" className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#E8B143]">
            {isNeed
              ? isHi
                ? 'खरीदार आवश्यकताएँ · केवल Pi (π)'
                : 'Customer Requirements · Pi (π) Only'
              : isHi
                ? 'विक्रेता और सेवा प्रदाता · केवल Pi (π)'
                : 'Sellers, Workers & Suppliers · Pi (π) Only'}
          </p>
          <h1 id="feed-heading" className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {isNeed ? t(language, 'needFeedTitle') : t(language, 'offerFeedTitle')}
          </h1>
          <p className="text-sm text-[#A89FC2] max-w-2xl leading-relaxed">
            {isNeed ? t(language, 'needFeedDesc') : t(language, 'offerFeedDesc')}
          </p>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setDirectoryOpen(true)}
            className="flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 rounded-xl border border-white/12 bg-[#141020] hover:bg-[#1B152B] text-xs sm:text-sm font-medium text-[#E5E0F5] transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Layers className="h-4 w-4 text-[#C4B5FD]" aria-hidden="true" />
            <span>
              {t(language, 'browseAZ')} ({categories.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onCreatePrefilled(mode)}
            className={`flex-1 sm:flex-none min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
              isNeed
                ? 'bg-[#7C3AED] hover:bg-[#6D28D9] text-white'
                : 'bg-[#E8B143] hover:bg-[#F0BE55] text-[#0B0812]'
            }`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{isNeed ? t(language, 'postNeed') : t(language, 'postOffer')}</span>
          </button>
        </div>
      </div>

      {/* Search + Filters Row */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8B80A8]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(language, 'searchPlaceholder')}
            aria-label={isNeed ? 'Search NEED listings' : 'Search OFFER listings'}
            className="w-full min-h-[46px] pl-10 pr-4 py-2.5 rounded-xl bg-[#141020] border border-white/10 text-sm text-white placeholder:text-[#7E749B] focus:outline-none focus:border-[#7C3AED] transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by trade reach"
            value={selectedScope}
            onChange={(e) => setSelectedScope(e.target.value as TradeScope | 'All')}
            className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 rounded-xl bg-[#141020] border border-white/10 text-xs font-medium text-[#E5E0F5] focus:outline-none focus:border-[#7C3AED]"
          >
            <option value="All" className="bg-[#141020]">
              {isHi ? 'सभी क्षेत्र' : 'All Reach'}
            </option>
            {TRADE_SCOPES.map((s) => (
              <option key={s} value={s} className="bg-[#141020]">
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by market scale"
            value={selectedMarket}
            onChange={(e) => setSelectedMarket(e.target.value as MarketType | 'All')}
            className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 rounded-xl bg-[#141020] border border-white/10 text-xs font-medium text-[#E5E0F5] focus:outline-none focus:border-[#7C3AED]"
          >
            <option value="All" className="bg-[#141020]">
              {isHi ? 'सभी स्तर' : 'All Scales'}
            </option>
            {MARKET_TYPES.map((m) => (
              <option key={m} value={m} className="bg-[#141020]">
                {m}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#141020] border border-white/10 shrink-0 w-full sm:w-auto">
            {(
              [
                { id: 'newest', label: isHi ? 'नए' : 'Newest' },
                { id: 'price_asc', label: isHi ? 'कम π' : 'Lowest' },
                { id: 'price_desc', label: isHi ? 'अधिक π' : 'Highest' },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setSortBy(option.id)}
                className={`flex-1 sm:flex-none min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sortBy === option.id
                    ? 'bg-[#7C3AED] text-white'
                    : 'text-[#A89FC2] hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Horizontal Category Filter Bar */}
      <div
        role="group"
        aria-label="Filter by A to Z sector"
        className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
      >
        <button
          type="button"
          onClick={() => setSelectedCategory('All')}
          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedCategory === 'All'
              ? 'bg-[#261D3D] text-[#F6CA65] border border-[#E8B143]/40'
              : 'bg-[#141020] text-[#A89FC2] border border-white/[0.08] hover:text-white hover:border-white/20'
          }`}
        >
          {t(language, 'allSectors')}
        </button>

        {categories.map((cat) => {
          const active = selectedCategory === cat.name;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#261D3D] text-[#F6CA65] border border-[#E8B143]/40'
                  : 'bg-[#141020] text-[#A89FC2] border border-white/[0.08] hover:text-white hover:border-white/20'
              }`}
            >
              {cat.shortName}
            </button>
          );
        })}
      </div>

      {/* Listings Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#141020] p-8 sm:p-10 text-center space-y-3">
          <p className="text-base font-semibold text-white">
            {isHi
              ? `इस फ़िल्टर के लिए कोई ${isNeed ? 'NEED' : 'OFFER'} पोस्ट नहीं मिली`
              : `No ${isNeed ? 'NEED' : 'OFFER'} listings match this filter yet`}
          </p>
          <p className="text-sm text-[#A89FC2] max-w-lg mx-auto">
            {isHi
              ? 'अपनी ज़रूरत या प्रस्ताव अपने शब्दों में, फ़ोटो/वीडियो और अपनी Pi कीमत के साथ तुरंत पोस्ट करें।'
              : 'Post this exact need or offer in your own words with photos/videos and your own Pi price.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedScope('All');
                  setSelectedMarket('All');
                  setSearchQuery('');
                }}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/15 bg-[#1B152B] hover:bg-[#261D3D] text-sm font-medium text-white transition-colors cursor-pointer"
              >
                {isHi ? 'फ़िल्टर रीसेट करें' : 'Reset Filters'}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onCreatePrefilled(mode, {
                  category: selectedCategory !== 'All' ? selectedCategory : undefined,
                  title: searchQuery.trim() || undefined,
                  tradeScope: selectedScope !== 'All' ? selectedScope : undefined,
                  marketType: selectedMarket !== 'All' ? selectedMarket : undefined,
                  currency: 'PI',
                })
              }
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              {isNeed ? t(language, 'postNeed') : t(language, 'postOffer')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {filtered.map((item) => {
            const linkedMatches = matchCountByListing.get(item.id) || 0;
            const totalAmount = item.pricePi * item.quantity;
            const trust = trustMap.get(item.authorUsername);
            const hasBreakdown =
              (typeof item.labourCost === 'number' && item.labourCost > 0) ||
              (typeof item.materialCost === 'number' && item.materialCost > 0);
            const mediaItems = item.media || [];
            const heroMedia = mediaItems[0];

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-white/[0.09] bg-[#141020] overflow-hidden flex flex-col justify-between hover:border-[#7C3AED]/45 transition-colors"
              >
                {/* Uploaded Photo / Video Preview Header */}
                {heroMedia && (
                  <div className="relative bg-black border-b border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxState({
                          title: item.title,
                          items: mediaItems,
                          index: 0,
                        })
                      }
                      aria-label={`View media for ${item.title}`}
                      className="block w-full aspect-[16/10] relative overflow-hidden group cursor-pointer"
                    >
                      {heroMedia.kind === 'image' ? (
                        <img
                          src={heroMedia.url}
                          alt={item.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <>
                          {heroMedia.posterUrl ? (
                            <img
                              src={heroMedia.posterUrl}
                              alt={item.title}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <video
                              src={heroMedia.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="h-full w-full object-cover"
                            />
                          )}
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <span className="h-12 w-12 rounded-full bg-black/70 border border-[#E8B143]/70 text-[#F6CA65] flex items-center justify-center shadow-lg">
                              <Play className="h-5 w-5 ml-0.5" aria-hidden="true" />
                            </span>
                          </span>
                        </>
                      )}

                      {/* Measured scrim + clean media count */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent" />
                      <div className="absolute bottom-2.5 right-3 flex items-center gap-2 text-[11px] font-medium text-white">
                        {heroMedia.kind === 'video' ? (
                          <span className="inline-flex items-center gap-1">
                            <Film className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
                            <span>Video</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <ImageIcon className="h-3.5 w-3.5 text-[#F6CA65]" aria-hidden="true" />
                            <span>Photo</span>
                          </span>
                        )}
                        {mediaItems.length > 1 && (
                          <span className="font-mono text-[#F6CA65]">
                            +{mediaItems.length - 1}
                          </span>
                        )}
                      </div>
                    </button>

                    {/* Additional Media Thumbnails Strip */}
                    {mediaItems.length > 1 && (
                      <div className="flex items-center gap-1.5 px-3 py-2 bg-[#0E0A17] overflow-x-auto">
                        {mediaItems.slice(1, 5).map((m, idx) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setLightboxState({
                                title: item.title,
                                items: mediaItems,
                                index: idx + 1,
                              })
                            }
                            aria-label={`Open attachment ${idx + 2}`}
                            className="h-11 w-14 rounded-lg overflow-hidden border border-white/12 shrink-0 relative bg-black cursor-pointer hover:border-[#E8B143]"
                          >
                            {m.kind === 'image' ? (
                              <img src={m.url} alt="" className="h-full w-full object-cover" />
                            ) : m.posterUrl ? (
                              <>
                                <img
                                  src={m.posterUrl}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                                <Play className="h-3.5 w-3.5 text-[#F6CA65] absolute inset-0 m-auto drop-shadow" />
                              </>
                            ) : (
                              <div className="h-full w-full flex items-center justify-center text-[#F6CA65]">
                                <Film className="h-4 w-4" />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    {/* Clean unboxed metadata row */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#9E94BA]">
                      <span
                        className={`font-semibold ${
                          isNeed ? 'text-[#C4B5FD]' : 'text-[#F6CA65]'
                        }`}
                      >
                        {item.category}
                      </span>
                      {item.subcategory && (
                        <>
                          <span aria-hidden="true">/</span>
                          <span className="text-[#B8AFCE]">{item.subcategory}</span>
                        </>
                      )}
                      {item.isDemo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#E8B143] font-medium">Test Data</span>
                        </>
                      )}
                    </div>

                    <h2 className="font-display text-base sm:text-lg font-semibold text-white leading-snug">
                      {item.title}
                    </h2>

                    <p className="text-sm text-[#B4ABD0] leading-relaxed line-clamp-3">
                      {item.description}
                    </p>

                    {/* Specs, Quantity, Location & Trust */}
                    <div className="pt-1 space-y-1.5 text-xs text-[#9E94BA]">
                      {hasBreakdown && (
                        <p className="font-mono text-[11px] text-[#E5E0F5] tabular-nums">
                          Quote: Labour {formatPi(item.labourCost ?? 0)} + Material{' '}
                          {formatPi(item.materialCost ?? 0)} / {item.unit}
                        </p>
                      )}
                      {item.specifications && (
                        <p className="text-[#C7BFE0] line-clamp-2">
                          <span className="text-[#857BA1]">Specs:</span> {item.specifications}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium tabular-nums text-[#E5E0F5]">
                          {isHi ? 'मात्रा' : 'Qty'} {item.quantity} {item.unit}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.marketType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.tradeScope}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[#A89FC2]">
                        <MapPin className="h-3.5 w-3.5 text-[#E8B143] shrink-0" aria-hidden="true" />
                        <span>{item.location}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#8E84A9]">{item.availability}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#8E84A9]">
                        <span>@{item.authorUsername}</span>
                        {trust && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#C4B5FD] tabular-nums">
                              Trust {trust.trustScore}/100
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(item.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Hairline divider + Pi Budget/Price & CTA */}
                  <div className="pt-4 border-t border-white/[0.08] flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#8E84A9]">
                        {isNeed
                          ? isHi
                            ? `Pi बजट / ${item.unit}`
                            : `Pi Budget / ${item.unit}`
                          : isHi
                            ? `Pi कीमत / ${item.unit}`
                            : `Pi Price / ${item.unit}`}
                      </p>
                      <p className="font-mono text-lg font-semibold text-[#F6CA65] tabular-nums leading-tight mt-0.5">
                        {formatPi(item.pricePi)}
                      </p>
                      {item.quantity > 1 && (
                        <p className="font-mono text-[11px] text-[#A89FC2] tabular-nums mt-0.5">
                          Total {formatPi(totalAmount)}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {linkedMatches > 0 ? (
                        <button
                          type="button"
                          onClick={() => onInspectMatchesForListing(item.id)}
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#261D3D] hover:bg-[#31254E] border border-[#7C3AED]/40 text-xs font-semibold text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <GitCompareArrows
                            className="h-3.5 w-3.5 text-[#F6CA65]"
                            aria-hidden="true"
                          />
                          <span>
                            {linkedMatches} {linkedMatches === 1 ? 'Match' : 'Matches'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onCreatePrefilled(oppositeType, {
                              category: item.category,
                              subcategory: item.subcategory,
                              quantity: item.quantity,
                              unit: item.unit,
                              currency: item.currency,
                              pricePi: item.pricePi,
                              labourCost: item.labourCost,
                              materialCost: item.materialCost,
                              quotationMode: item.quotationMode,
                              location: item.location,
                              marketType: item.marketType,
                              tradeScope: item.tradeScope,
                              title: isNeed ? `Offer: ${item.title}` : `Need: ${item.title}`,
                            })
                          }
                          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-white/12 hover:border-[#7C3AED]/50 bg-[#1B152B] text-xs font-medium text-[#E5E0F5] hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <span>
                            {isNeed
                              ? isHi
                                ? 'ऑफ़र दें'
                                : 'Quote / Offer'
                              : isHi
                                ? 'माँग पोस्ट करें'
                                : 'Request This'}
                          </span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Mobile-Friendly Photo & Video Lightbox */}
      {lightboxState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxState.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 backdrop-blur-md p-3 sm:p-6"
        >
          <div
            className="absolute inset-0"
            onClick={() => setLightboxState(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-3xl rounded-2xl border border-white/15 bg-[#110D1B] overflow-hidden shadow-2xl">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {lightboxState.title}
                </p>
                <p className="text-xs text-[#9E94BA] font-mono tabular-nums">
                  {lightboxState.index + 1} / {lightboxState.items.length} ·{' '}
                  {lightboxState.items[lightboxState.index]?.kind === 'video' ? 'Video' : 'Photo'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxState(null)}
                aria-label="Close media viewer"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.08] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative bg-black flex items-center justify-center max-h-[70dvh]">
              {lightboxState.items[lightboxState.index]?.kind === 'video' ? (
                <video
                  key={lightboxState.items[lightboxState.index].id}
                  src={lightboxState.items[lightboxState.index].url}
                  poster={lightboxState.items[lightboxState.index].posterUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-[70dvh] w-full object-contain"
                />
              ) : (
                <img
                  src={lightboxState.items[lightboxState.index]?.url}
                  alt={lightboxState.title}
                  className="max-h-[70dvh] w-full object-contain"
                />
              )}

              {lightboxState.items.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous attachment"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev
                          ? {
                              ...prev,
                              index:
                                (prev.index - 1 + prev.items.length) % prev.items.length,
                            }
                          : null
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-black/70 hover:bg-black text-white border border-white/15 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next attachment"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index + 1) % prev.items.length,
                            }
                          : null
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 h-11 w-11 rounded-full bg-black/70 hover:bg-black text-white border border-white/15 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* A-to-Z Global Sector Directory Modal */}
      {directoryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sector-directory-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
        >
          <div className="absolute inset-0" onClick={() => setDirectoryOpen(false)} aria-hidden="true" />
          <div className="relative z-10 w-full sm:max-w-4xl max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-white/12 bg-[#141020] text-[#F4F1FA]">
            <div className="sticky top-0 z-10 bg-[#141020]/95 backdrop-blur-md px-5 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div>
                <h2 id="sector-directory-title" className="font-display text-lg font-bold text-white">
                  {isHi
                    ? 'संपूर्ण A–Z कार्य, सेवा और उद्योग डायरेक्टरी'
                    : 'Complete A–Z Work, Services & Industry Directory'}
                </h2>
                <p className="text-xs text-[#A89FC2] mt-0.5">
                  {isHi
                    ? 'घरेलू मरम्मत, मकान निर्माण, कृषि, फैब्रिकेशन, रोज़गार और असीमित कस्टम श्रेणियाँ।'
                    : 'Daily household repairs, complete house construction, agriculture, fabrication, manpower, and unlimited custom categories.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectoryOpen(false)}
                aria-label="Close sector directory"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#A89FC2] hover:text-white hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="rounded-xl border border-white/[0.08] bg-[#0B0812] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.name);
                        setDirectoryOpen(false);
                      }}
                      className="text-left font-display text-sm font-semibold text-white hover:text-[#F6CA65] transition-colors cursor-pointer"
                    >
                      {cat.name}
                    </button>
                    <p className="text-xs text-[#9E94BA] leading-relaxed">{cat.summary}</p>
                    <p className="text-[11px] text-[#7E749B] leading-relaxed">
                      {cat.subcategories.slice(0, 5).join(' · ')}
                      {cat.subcategories.length > 5 ? ` · +${cat.subcategories.length - 5} more` : ''}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-white/[0.06] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDirectoryOpen(false);
                        onCreatePrefilled('NEED', { category: cat.name });
                      }}
                      className="flex-1 min-h-[40px] rounded-lg bg-[#1B152B] hover:bg-[#261D3D] text-xs font-medium text-[#C4B5FD] cursor-pointer"
                    >
                      {isHi ? 'NEED पोस्ट करें' : 'Post NEED'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectoryOpen(false);
                        onCreatePrefilled('OFFER', { category: cat.name });
                      }}
                      className="flex-1 min-h-[40px] rounded-lg bg-[#1B152B] hover:bg-[#261D3D] text-xs font-medium text-[#F6CA65] cursor-pointer"
                    >
                      {isHi ? 'OFFER पोस्ट करें' : 'Post OFFER'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
