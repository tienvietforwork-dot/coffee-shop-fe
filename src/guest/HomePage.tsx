import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightOutlined, LeftOutlined, RightOutlined, TagOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';

import { errorMessage } from '@/api/client';
import { publicApi } from '@/api/public';
import { promotionsApi, type ActiveCampaign, type MiniGamePlayResponse, type MiniGameResponse } from '@/api/promotions';
import type { MenuCoffee } from '@/api/types';
import { date, money } from '@/lib/format';
import { flyToCart } from '@/lib/flyToCart';
import { useGuestStore } from '@/store/guestStore';

import { AddToCartModal } from './AddToCartModal';
import { CoffeeCard } from './CoffeeCard';
import { MerchandisingSections } from './MerchandisingSections';
import { ScrollRow } from './ScrollRow';
import { useCart } from './useCart';
import MiniGameCard from '@/admin/pages/promotions/MiniGameCard';
import MiniGamePlayModal from '@/admin/pages/promotions/MiniGamePlayModal';
import RewardModal from '@/admin/pages/promotions/RewardModal';

type CampaignBannerItem = { id: string | number; code?: string; name: string; description?: string; endDate?: string; featuredCount?: number; };
type RawCampaignLike = { id?: number; code?: string; name: string; description?: string; status?: string; startDate?: string; endDate?: string; featuredCount?: number; items?: Array<{ isFeatured?: boolean }>; };

const isActiveCampaignInPeriod = (campaign: RawCampaignLike): boolean => {
  if ((campaign.status ?? '').toUpperCase() !== 'ACTIVE') return false;
  const now = dayjs();
  if (campaign.startDate && dayjs(campaign.startDate).isValid() && now.isBefore(dayjs(campaign.startDate))) { return false; }
  if (campaign.endDate && dayjs(campaign.endDate).isValid() && now.isAfter(dayjs(campaign.endDate))) { return false; }
  return true;
};

const isActiveMiniGameInPeriod = (game: MiniGameResponse): boolean => {
  if ((game.status ?? '').toUpperCase() !== 'ACTIVE') return false;
  const now = dayjs();
  if (game.startDate && dayjs(game.startDate).isValid() && now.isBefore(dayjs(game.startDate))) { return false; }
  if (game.endDate && dayjs(game.endDate).isValid() && now.isAfter(dayjs(game.endDate))) { return false; }
  return true;
};

function resolveRemainingUserPlays(game: MiniGameResponse, localPlayedCount = 0): number | null {
  const maxPlaysPerUser = game.maxPlaysPerUser ?? 1;
  if (maxPlaysPerUser <= 0) return null;
  const serverRemaining = game.remainingUserPlays;
  if (serverRemaining != null) { return Math.max(0, Math.min(serverRemaining, Math.max(0, maxPlaysPerUser - localPlayedCount))); }
  if (localPlayedCount > 0) { return Math.max(0, maxPlaysPerUser - localPlayedCount); }
  return null;
}

function withEffectiveUserPlays(game: MiniGameResponse, localPlayedByGame: Record<number, number>): MiniGameResponse {
  const localPlayed = localPlayedByGame[game.id] ?? 0;
  const effectiveRemaining = resolveRemainingUserPlays(game, localPlayed);
  return { ...game, remainingUserPlays: effectiveRemaining ?? game.remainingUserPlays ?? null, };
}

function hasRemainingGamePlays(game: MiniGameResponse): boolean {
  const remainingQuota = Math.max(0, (game.maxQuantity ?? 0) - (game.quantity ?? 0));
  if (remainingQuota <= 0) return false;
  const maxPlaysPerUser = game.maxPlaysPerUser ?? 1;
  if (maxPlaysPerUser > 0 && game.remainingUserPlays != null && game.remainingUserPlays <= 0) { return false; }
  return true;
}

/**
 * Trang chủ: hero, banner chiến dịch (chỉ ACTIVE), ưu đãi đơn hàng, món đang giảm giá, khu vực nổi bật và mini game.
 */
export function HomePage() {
  const queryClient = useQueryClient();
  const { data: menu } = useQuery({ queryKey: ['menu'], queryFn: publicApi.menu });
  const tableNo = useGuestStore(s => s.tableNo);
  const [picked, setPicked] = useState<MenuCoffee | null>(null);
  const [bannerIndex, setBannerIndex] = useState(0);
  const { add } = useCart();

  const [selectedGameId, setSelectedGameId] = useState<number | null>(null);
  const [playModalOpen, setPlayModalOpen] = useState(false);

  const [activeGameId, setActiveGameId] = useState<number | null>(null);
  const [lastPlayedGameId, setLastPlayedGameId] = useState<number | null>(null);
  const [playSeqByGame, setPlaySeqByGame] = useState<Record<number, number>>({});
  const [resetSeqByGame, setResetSeqByGame] = useState<Record<number, number>>({});
  const [resultsByGame, setResultsByGame] = useState<Record<number, MiniGamePlayResponse>>({});
  const [localPlayedByGame, setLocalPlayedByGame] = useState<Record<number, number>>({});

  const [modalResult, setModalResult] = useState<MiniGamePlayResponse | null>(null);
  const [playError, setPlayError] = useState<{ status?: number | null; message: string } | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);

  const menuCampaigns = useMemo<RawCampaignLike[]>(() => {
    const extMenu = menu as | (typeof menu & { campaigns?: RawCampaignLike[]; activeCampaigns?: RawCampaignLike[]; }) | undefined;
    return extMenu?.campaigns ?? extMenu?.activeCampaigns ?? [];
  }, [menu]);

  const { data: fallbackCampaigns = [] } = useQuery<ActiveCampaign[]>({ queryKey: ['guest-active-campaigns'], queryFn: () => promotionsApi.activeCampaigns(), enabled: menuCampaigns.length === 0, staleTime: 60_000, retry: false, });
  const { data: rawMiniGames = [], isLoading: miniGamesLoading, isError: miniGamesError, error: miniGamesQueryError, refetch: refetchMiniGames, } = useQuery<MiniGameResponse[]>({ queryKey: ['guest-available-minigames'], queryFn: () => promotionsApi.availableMinigames(), staleTime: 30_000, retry: false, });
  const playableMiniGames = useMemo(() => { const list = Array.isArray(rawMiniGames) ? rawMiniGames.filter(isActiveMiniGameInPeriod) : []; return list.filter(g => g.gameType === 'LUCKY_WHEEL' || g.gameType === 'FLIP_CARD').map(g => withEffectiveUserPlays(g, localPlayedByGame)); }, [rawMiniGames, localPlayedByGame]);
  const playMutation = useMutation({
    mutationFn: (id: number) => promotionsApi.playMinigame(id),
    onMutate: id => { setActiveGameId(id); setLastPlayedGameId(id); setResultsByGame(prev => { const next = { ...prev }; delete next[id]; return next; }); setPlaySeqByGame(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 })); setPlayError(null); },
    onSuccess: (res, id) => { setLocalPlayedByGame(prev => ({ ...prev, [id]: (prev[id] ?? 0) + 1 })); setResultsByGame(prev => ({ ...prev, [id]: res })); setModalResult(res); },
    onError: (err, id) => {
      const status = (err as { response?: { status?: number } })?.response?.status ?? null;
      const msg = errorMessage(err, 'Không thể quay mini game');
      if (status === 409 || status === 429) { const game = playableMiniGames.find(g => g.id === id); if (game && (game.maxPlaysPerUser ?? 1) > 0) { setLocalPlayedByGame(prev => ({ ...prev, [id]: Math.max(prev[id] ?? 0, game.maxPlaysPerUser ?? 1) })); } }
      setModalResult(null);
      setPlayError({ status, message: msg });
      setRewardOpen(true);
      queryClient.invalidateQueries({ queryKey: ['guest-available-minigames'] });
    },
    onSettled: () => { setActiveGameId(null); },
  });

  const quickAdd = (coffee: MenuCoffee, photo: HTMLImageElement | null) => { flyToCart(photo, photo?.currentSrc); add.mutate({ coffeeId: coffee.id, quantity: 1 }); };

  const discounted = useMemo(() => {
    const byId = new Map<number, MenuCoffee>();
    for (const c of menu?.categories ?? []) {
      for (const coffee of c.coffees) {
        if (coffee.salePrice != null && coffee.salePrice < coffee.price) byId.set(coffee.id, coffee);
      }
    }
    return [...byId.values()];
  }, [menu]);

  const campaignBanners = useMemo<CampaignBannerItem[]>(() => {
    const source: RawCampaignLike[] = menuCampaigns.length > 0 ? menuCampaigns : fallbackCampaigns;
    return source.filter(isActiveCampaignInPeriod).map((c, idx) => ({ id: c.id ?? c.code ?? `cmp-active-${idx}`, code: c.code, name: c.name, description: c.description, endDate: c.endDate, featuredCount: c.featuredCount ?? c.items?.filter(i => i.isFeatured).length ?? 0, }));
  }, [menuCampaigns, fallbackCampaigns]);
  useEffect(() => { if (bannerIndex >= campaignBanners.length) { setBannerIndex(0); } }, [bannerIndex, campaignBanners.length]);
  const activeCampaign = campaignBanners[bannerIndex];
  const miniGameErrorStatus = (miniGamesQueryError as { response?: { status?: number } } | null)?.response?.status ?? null;
  const selectedGame = useMemo(() => playableMiniGames.find(g => g.id === selectedGameId) ?? null, [playableMiniGames, selectedGameId]);
  const lastPlayedGame = useMemo(() => { if (lastPlayedGameId == null) return null; return playableMiniGames.find(g => g.id === lastPlayedGameId) ?? null; }, [playableMiniGames, lastPlayedGameId]);
  const canPlayAgain = useMemo(() => { if (!lastPlayedGame) return false; return hasRemainingGamePlays(lastPlayedGame); }, [lastPlayedGame]);
  const handleOpenGame = (game: MiniGameResponse) => { setSelectedGameId(game.id); setPlayModalOpen(true); };
  const handlePlayAgain = () => {
    if (!lastPlayedGame || playMutation.isPending || !canPlayAgain) return;
    const gameId = lastPlayedGame.id;
    setRewardOpen(false);
    setModalResult(null);
    setPlayError(null);
    setSelectedGameId(gameId);
    setPlayModalOpen(true);
    setResultsByGame(prev => { const next = { ...prev }; delete next[gameId]; return next; });
    if (lastPlayedGame.gameType === 'FLIP_CARD') { setResetSeqByGame(prev => ({ ...prev, [gameId]: (prev[gameId] ?? 0) + 1 })); }
    playMutation.mutate(gameId);
  };

  return (
    <>
      <section className="g-hero">
        <div className="g-container g-hero-inner">
          <div className="g-hero-text">
            <span className="g-eyebrow">{tableNo ? `Bạn đang ngồi bàn ${tableNo}` : 'Rang mộc · Pha tay · Mỗi ngày'}</span>
            <h1> Một ly cà phê <br /> <em>đúng gu</em> của bạn. </h1>
            <p>Chọn món và đặt ngay — uống tại bàn, mang đi hay giao tận nơi.</p>
            <Link to="/menu" className="g-cta"> Xem thực đơn </Link>
          </div>
          <div className="g-hero-art" aria-hidden> <img src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=900&q=80" alt="" /> </div>
        </div>
      </section>

      {!!activeCampaign && (
        <section className="g-container g-banner-wrap" aria-label="Banner chiến dịch">
          <div className="g-banner">
            <div className="g-banner-copy">
              <div className="g-banner-meta">
                <span className="g-banner-tag">Chiến dịch · {activeCampaign.code || 'ACTIVE'}</span>
                {!!activeCampaign.featuredCount && <span className="g-banner-pill">{activeCampaign.featuredCount} mục nổi bật</span>}
              </div>
              <h2>{activeCampaign.name}</h2>
              <p>
                {activeCampaign.description || 'Ưu đãi và voucher đang áp dụng trực tiếp tại quán.'}
                {activeCampaign.endDate ? ` · Đến ${date(activeCampaign.endDate)}` : ''}
              </p>
            </div>

            <div className="g-banner-actions">
              {campaignBanners.length > 1 && (
                <div className="g-banner-nav">
                  <button type="button" className="g-banner-nav-btn" aria-label="Chiến dịch trước" onClick={() => setBannerIndex(prev => (prev - 1 + campaignBanners.length) % campaignBanners.length)}> <LeftOutlined /> </button>
                  <span className="g-banner-counter"> {bannerIndex + 1}/{campaignBanners.length} </span>
                  <button type="button" className="g-banner-nav-btn" aria-label="Chiến dịch tiếp theo" onClick={() => setBannerIndex(prev => (prev + 1) % campaignBanners.length)}> <RightOutlined /> </button>
                </div>
              )}
              <Link to="/menu" className="g-banner-btn"> Khám phá ngay <ArrowRightOutlined /> </Link>
            </div>
          </div>
        </section>
      )}

      {!!menu?.orderPromotions.length && (
        <section className="g-container g-promos">
          {menu.orderPromotions.map(p => (
            <div key={p.id} className="g-promo">
              <TagOutlined className="g-promo-icon" />
              <div>
                <strong>{p.name}</strong>
                <span>
                  {p.discountPercent ? (p.discountType === 'FIXED_AMOUNT' ? `Giảm ${money(p.discountPercent)}` : `Giảm ${p.discountPercent}%`) : ''}
                  {p.minOrderAmount ? ` cho đơn từ ${money(p.minOrderAmount)}` : ''}
                  {' · đến '}
                  {date(p.endDate)}
                </span>
              </div>
            </div>
          ))}
        </section>
      )}

      {!!discounted.length && (
        <section className="g-container g-section">
          <div className="g-section-head g-section-head-row">
            <div> <h2> Đang giảm giá <span className="g-section-count">{discounted.length} món</span> </h2> <p>Ưu đãi trên các món đang có giá giảm.</p> </div>
            <Link to="/menu" className="g-link-more"> Xem thực đơn <ArrowRightOutlined /> </Link>
          </div>
          <ScrollRow>
            {discounted.map(coffee => ( <CoffeeCard key={coffee.id} coffee={coffee} soldOut={!coffee.available} onPick={() => setPicked(coffee)} onQuickAdd={photo => quickAdd(coffee, photo)} /> ))}
          </ScrollRow>
        </section>
      )}

      <MerchandisingSections />
      <section className="g-container g-section" aria-label="Mini game nhận quà">
        <div className="g-section-head g-section-head-row">
          <div> <h2> Mini game nhận quà <span className="g-section-count">{playableMiniGames.length}</span> </h2> <p>Chọn mini game để mở khung chơi vòng quay hoặc lật thẻ nhận quà.</p> </div>
          <button type="button" className="g-link-more" style={{ borderRadius: 999, height: 32, paddingInline: 14, fontWeight: 500, borderColor: '#dfd5c7', color: '#5c4a3b', background: '#fffaf3', boxShadow: '0 1px 2px rgba(92, 74, 59, 0.06)' }} onClick={() => refetchMiniGames()}> Tải lại </button>
        </div>

        {miniGamesLoading ? ( <div className="g-promo"> <span>Đang tải danh sách mini game...</span> </div> ) : miniGamesError ? (
          <div className="g-promo" style={{ justifyContent: 'space-between', gap: 12 }}>
            <div> <strong>Không thể tải mini game</strong> <div> <span> {miniGameErrorStatus === 401 ? 'Vui lòng đăng nhập tài khoản khách hàng để xem mini game.' : miniGameErrorStatus === 403 ? 'Tài khoản hiện tại chưa được cấp quyền xem mini game (403 Forbidden).' : errorMessage(miniGamesQueryError, 'Đã xảy ra lỗi khi tải mini game.')} </span> </div> </div>
            <button type="button" className="g-banner-btn" onClick={() => refetchMiniGames()}> Thử lại </button>
          </div>
        ) : playableMiniGames.length === 0 ? (
          <div className="g-promo"> <span>Hiện chưa có mini game đang mở dành cho tài khoản của bạn.</span> </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}> {playableMiniGames.map(game => ( <MiniGameCard key={game.id} game={game} maxPlaysPerUser={game.maxPlaysPerUser} onOpen={handleOpenGame} /> ))} </div>
        )}
      </section>

      <section className="g-container g-home-cta"> <Link to="/menu" className="g-cta"> Xem toàn bộ thực đơn <ArrowRightOutlined /> </Link> </section>

      <AddToCartModal coffee={picked} onClose={() => setPicked(null)} />

      <MiniGamePlayModal
        open={playModalOpen && Boolean(selectedGame)}
        game={selectedGame}
        playing={playMutation.isPending && selectedGame != null && activeGameId === selectedGame.id}
        playSeq={selectedGame ? (playSeqByGame[selectedGame.id] ?? 0) : 0}
        resetSeq={selectedGame ? (resetSeqByGame[selectedGame.id] ?? 0) : 0}
        playResult={selectedGame ? (resultsByGame[selectedGame.id] ?? null) : null}
        onPlay={g => { if (playMutation.isPending || !hasRemainingGamePlays(g)) return; playMutation.mutate(g.id); }}
        onPlayComplete={res => { setModalResult(res); setPlayError(null); setRewardOpen(true); queryClient.invalidateQueries({ queryKey: ['guest-available-minigames'] }); }}
        onClose={() => setPlayModalOpen(false)}
      />

      <RewardModal
        open={rewardOpen}
        result={modalResult}
        errorMessage={playError?.message ?? null}
        errorStatus={playError?.status ?? null}
        canPlayAgain={canPlayAgain}
        onPlayAgain={handlePlayAgain}
        onClose={() => { setRewardOpen(false); setPlayError(null); }}
      />
    </>
  );
}

export default HomePage;
