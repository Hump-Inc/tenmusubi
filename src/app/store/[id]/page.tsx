"use client";

import { use, useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  MapPin,
  Share2,
  MessageCircle,
  ExternalLink,
  Loader2,
  Store,
  Globe,
  ArrowLeft,
  Trophy,
  Heart,
  Eye,
  ChevronLeft,
  ChevronRight,
  Truck,
  CalendarDays,
} from "lucide-react";
import { Instagram, Twitter } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { formatEventDate } from "@/lib/eventFormat";

interface UpcomingEvent {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  venueName: string;
  area: string;
}

interface StoreData {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  area: string | null;
  tags: string | null;
  website: string | null;
  instagram: string | null;
  twitter: string | null;
  isActive: boolean;
  images: { id: string; url: string }[];
  owner: {
    id: string;
    name: string | null;
    image: string | null;
  } | null;
  ownerIntro: string | null;
  recommendedItems: string | null;
  commitment: string | null;
  calendarImageUrl: string | null;
  availableAreas: string | null;
  newsText: string | null;
  newsImageUrl: string | null;
  messageToOwners: string | null;
  motto: string | null;
  vehicleLength: number | null;
  vehicleWidth: number | null;
  vehicleHeight: number | null;
}

export default function StoreDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    }>
      <StoreDetailContent params={params} />
    </Suspense>
  );
}

function StoreDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { data: session } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDraftPreview = searchParams.get("draft") === "true";
  const [store, setStore] = useState<StoreData | null>(null);
  const [isDraft, setIsDraft] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [rankInfo, setRankInfo] = useState<{ rank: number; area: string } | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  // これからの出店予定。ファンが「次はどこで会えるか」を知るためのもの（2026-12-11 MTG）
  const [upcoming, setUpcoming] = useState<UpcomingEvent[]>([]);

  useEffect(() => {
    if (isDraftPreview) return;
    fetch(`/api/stores/${id}/upcoming-events`)
      .then((res) => (res.ok ? res.json() : { events: [] }))
      .then((data) => setUpcoming(data.events ?? []))
      .catch(() => {});
  }, [id, isDraftPreview]);

  const galleryImages = store?.images?.length
    ? store.images.map((img: { url: string }) => img.url)
    : [];

  const goToPrev = useCallback(() => {
    setCurrentImageIndex((prev) => (prev === 0 ? galleryImages.length - 1 : prev - 1));
  }, [galleryImages.length]);
  const goToNext = useCallback(() => {
    setCurrentImageIndex((prev) => (prev === galleryImages.length - 1 ? 0 : prev + 1));
  }, [galleryImages.length]);

  useEffect(() => {
    const fetchStore = async () => {
      try {
        const url = isDraftPreview
          ? `/api/stores/${id}?draft=true`
          : `/api/stores/${id}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setStore(data);
          setIsDraft(!!data._isDraft);
        }
      } catch (error) {
        console.error("Error fetching store:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchStore();
  }, [id, isDraftPreview]);

  // ランキング情報を取得
  useEffect(() => {
    if (!store?.area) return;
    const fetchRank = async () => {
      try {
        const res = await fetch(`/api/rankings?prefecture=${encodeURIComponent(store.area!)}&limit=50`);
        if (res.ok) {
          const data = await res.json();
          const found = data.rankings.find((r: { id: string }) => r.id === id);
          if (found) {
            setRankInfo({ rank: found.rank, area: store.area! });
          }
        }
      } catch {
        // silent
      }
    };
    fetchRank();
  }, [store?.area, id]);

  // お気に入り状態を確認
  useEffect(() => {
    const checkFavorite = async () => {
      if (!session?.user) return;
      try {
        const res = await fetch("/api/store-favorites");
        if (res.ok) {
          const favorites = await res.json();
          setIsFavorite(favorites.some((f: { store: { id: string } }) => f.store.id === id));
        }
      } catch (error) {
        console.error("Error checking favorite:", error);
      }
    };
    checkFavorite();
  }, [session, id]);

  const handleToggleFavorite = async () => {
    if (!session?.user) {
      router.push("/login");
      return;
    }

    setIsFavoriteLoading(true);
    try {
      if (isFavorite) {
        await fetch(`/api/store-favorites?storeId=${id}`, { method: "DELETE" });
        setIsFavorite(false);
      } else {
        await fetch("/api/store-favorites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storeId: id }),
        });
        setIsFavorite(true);
      }
    } catch (error) {
      console.error("Error toggling favorite:", error);
    } finally {
      setIsFavoriteLoading(false);
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: store?.name,
          url: window.location.href,
        });
      } catch {
        // User cancelled share
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert("URLをコピーしました");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </main>
        <Footer />
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <p className="text-muted-foreground">店舗が見つかりませんでした</p>
            <Button asChild className="mt-4 rounded-full">
              <Link href="/search?type=vendor">出店者一覧に戻る</Link>
            </Button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const tags = store.tags ? JSON.parse(store.tags) : [];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />

      <main className="flex-1">
        {/* Preview Banner */}
        {(isDraft || !store.isActive) && (
          <div className="bg-amber-50 border-b border-amber-200">
            <div className="container mx-auto px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-800 text-sm font-medium">
                <Eye className="h-4 w-4" />
                {isDraft
                  ? "下書きプレビュー表示中（この内容はまだ公開されていません）"
                  : "プレビュー表示中（このページは非公開です）"}
              </div>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full text-xs h-7 border-amber-300 text-amber-800 hover:bg-amber-100"
                asChild
              >
                <Link href={`/stores/${id}/edit`}>
                  編集に戻る
                </Link>
              </Button>
            </div>
          </div>
        )}

        {/* Breadcrumb */}
        <div className="bg-cream py-3">
          <div className="container mx-auto px-4">
            <nav className="text-sm text-muted-foreground">
              <Link href="/" className="hover:text-primary">
                ホーム
              </Link>
              <span className="mx-2">/</span>
              <Link href="/search?type=vendor" className="hover:text-primary">
                出店者一覧
              </Link>
              <span className="mx-2">/</span>
              <span className="text-foreground">{store.name}</span>
            </nav>
          </div>
        </div>

        {/* Gallery or Placeholder */}
        <section className="py-6">
          <div className="container mx-auto px-4">
            {galleryImages.length > 0 ? (
              <>
                {/* Mobile: Carousel */}
                <div className="md:hidden relative rounded-2xl overflow-hidden">
                  <div className="relative aspect-[4/3]">
                    <Image
                      src={galleryImages[currentImageIndex]}
                      alt={`${store.name} ${currentImageIndex + 1}`}
                      fill
                      className="object-cover"
                      priority
                    />
                  </div>
                  {galleryImages.length > 1 && (
                    <>
                      <button
                        onClick={goToPrev}
                        className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1.5"
                        aria-label="前の画像"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        onClick={goToNext}
                        className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/40 text-white rounded-full p-1.5"
                        aria-label="次の画像"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
                        {galleryImages.map((_, i) => (
                          <button
                            key={i}
                            onClick={() => setCurrentImageIndex(i)}
                            className={`w-2 h-2 rounded-full transition-colors ${
                              i === currentImageIndex ? "bg-white" : "bg-white/50"
                            }`}
                            aria-label={`画像 ${i + 1}`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Desktop: Grid */}
                <div className="hidden md:grid grid-cols-4 gap-4 rounded-2xl overflow-hidden">
                  <div className="col-span-2 row-span-2 relative aspect-square">
                    <Image
                      src={galleryImages[0]}
                      alt={store.name}
                      fill
                      className="object-cover"
                      priority
                    />
                  </div>
                  {galleryImages.slice(1, 5).map((image, index) => (
                    <div
                      key={index}
                      className="relative aspect-square"
                    >
                      <Image
                        src={image}
                        alt={`${store.name} ${index + 2}`}
                        fill
                        className="object-cover"
                      />
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="bg-gray-100 rounded-2xl aspect-[2/1] flex items-center justify-center">
                <Store className="h-16 w-16 text-gray-300" />
              </div>
            )}
          </div>
        </section>

        {/* Content */}
        <section className="py-8">
          <div className="container mx-auto px-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Main Content */}
              <div className="lg:col-span-2 space-y-8">
                {/* Header */}
                <div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {store.category && (
                      <Badge variant="default" className="rounded-full">
                        {store.category}
                      </Badge>
                    )}
                    {tags.map((tag: string) => (
                      <Badge
                        key={tag}
                        variant="secondary"
                        className="rounded-full"
                      >
                        {tag}
                      </Badge>
                    ))}
                  </div>
                  <h1 className="text-2xl md:text-3xl font-bold">{store.name}</h1>
                  {rankInfo && (
                    <Link
                      href="/ranking"
                      className="inline-flex items-center gap-1.5 mt-2 bg-amber-50 text-amber-700 rounded-full px-3 py-1 text-sm font-medium hover:bg-amber-100 transition-colors"
                    >
                      <Trophy className="h-4 w-4" />
                      #{rankInfo.rank} in {rankInfo.area}
                    </Link>
                  )}
                  {store.area && (
                    <div className="mt-3 flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4" />
                      <span>主な出店エリア: {store.area}</span>
                    </div>
                  )}
                </div>

                {/* Actions (Mobile) */}
                <div className="flex gap-3 lg:hidden">
                  {store.owner && (
                    <Button className="flex-1 rounded-full" asChild>
                      <Link href="/messages">
                        <MessageCircle className="mr-2 h-4 w-4" />
                        メッセージを送る
                      </Link>
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="icon"
                    className="rounded-full"
                    onClick={handleToggleFavorite}
                    disabled={isFavoriteLoading}
                  >
                    <Heart className={`h-4 w-4 ${isFavorite ? "fill-red-500 text-red-500" : ""}`} />
                  </Button>
                  <Button variant="outline" size="icon" className="rounded-full" onClick={handleShare}>
                    <Share2 className="h-4 w-4" />
                  </Button>
                </div>

                <Separator />

                {/* Description */}
                <div>
                  <h2 className="text-lg font-semibold mb-4">店舗紹介</h2>
                  <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                    {store.description || "店舗紹介はまだ登録されていません。"}
                  </p>
                </div>

                {/* SNS Links (if any) */}
                {(store.instagram || store.twitter || store.website) && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">SNS・ウェブサイト</h2>
                      <div className="flex flex-wrap gap-4">
                        {store.website && (
                          <Link
                            href={store.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
                          >
                            <Globe className="h-5 w-5" />
                            <span>ウェブサイト</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        )}
                        {store.instagram && (
                          <Link
                            href={`https://instagram.com/${store.instagram.replace("@", "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
                          >
                            <Instagram className="h-5 w-5" />
                            <span>{store.instagram}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        )}
                        {store.twitter && (
                          <Link
                            href={`https://twitter.com/${store.twitter.replace("@", "")}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
                          >
                            <Twitter className="h-5 w-5" />
                            <span>{store.twitter}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* オーナー・スタッフ紹介 */}
                {store.ownerIntro && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">オーナー・スタッフ紹介</h2>
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                        {store.ownerIntro}
                      </p>
                    </div>
                  </>
                )}

                {/* おすすめ商品 */}
                {store.recommendedItems && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">おすすめ商品</h2>
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                        {store.recommendedItems}
                      </p>
                    </div>
                  </>
                )}

                {/* こだわりポイント */}
                {store.commitment && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">こだわりポイント</h2>
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                        {store.commitment}
                      </p>
                    </div>
                  </>
                )}

                {/* 車両サイズ（キッチンカーかつ値がある時のみ） */}
                {store.category === "キッチンカー" &&
                  (store.vehicleLength || store.vehicleWidth || store.vehicleHeight) && (
                    <>
                      <Separator />
                      <div>
                        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                          <Truck className="h-5 w-5 text-primary" />
                          車両サイズ
                        </h2>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="rounded-xl bg-gray-50 p-4 text-center">
                            <p className="text-xs text-gray-600 mb-1">全長</p>
                            <p className="text-lg font-semibold text-gray-900">
                              {store.vehicleLength ? `${store.vehicleLength}` : "—"}
                              <span className="text-sm font-normal text-gray-600 ml-1">
                                cm
                              </span>
                            </p>
                          </div>
                          <div className="rounded-xl bg-gray-50 p-4 text-center">
                            <p className="text-xs text-gray-600 mb-1">全幅</p>
                            <p className="text-lg font-semibold text-gray-900">
                              {store.vehicleWidth ? `${store.vehicleWidth}` : "—"}
                              <span className="text-sm font-normal text-gray-600 ml-1">
                                cm
                              </span>
                            </p>
                          </div>
                          <div className="rounded-xl bg-gray-50 p-4 text-center">
                            <p className="text-xs text-gray-600 mb-1">高さ</p>
                            <p className="text-lg font-semibold text-gray-900">
                              {store.vehicleHeight ? `${store.vehicleHeight}` : "—"}
                              <span className="text-sm font-normal text-gray-600 ml-1">
                                cm
                              </span>
                            </p>
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                {/* 出店予定（てんむすびで出店が決まったイベント） */}
                {upcoming.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">出店予定</h2>
                      <ul className="space-y-2">
                        {upcoming.map((e) => (
                          <li key={e.id}>
                            <Link
                              href={`/events/${e.id}`}
                              className="flex items-start gap-3 rounded-xl border border-gray-100 p-3 hover:border-orange-200"
                            >
                              <CalendarDays className="h-5 w-5 shrink-0 text-orange-500 mt-0.5" />
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-gray-900">{e.title}</p>
                                <p className="text-xs text-gray-500">
                                  {formatEventDate(e.startAt, e.endAt)} ・ {e.area} {e.venueName}
                                </p>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}

                {/* 出店カレンダー */}
                {store.calendarImageUrl && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">出店カレンダー</h2>
                      <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-gray-100">
                        <Image
                          src={store.calendarImageUrl}
                          alt="出店カレンダー"
                          fill
                          className="object-contain"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* 出店可能な県 */}
                {store.availableAreas && (() => {
                  try {
                    const areas: string[] = JSON.parse(store.availableAreas);
                    if (areas.length === 0) return null;
                    return (
                      <>
                        <Separator />
                        <div>
                          <h2 className="text-lg font-semibold mb-4">出店可能な県</h2>
                          <div className="flex flex-wrap gap-2">
                            {areas.map((area: string) => (
                              <Badge key={area} variant="secondary" className="rounded-full">
                                {area}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </>
                    );
                  } catch {
                    return null;
                  }
                })()}

                {/* お知らせ */}
                {(store.newsText || store.newsImageUrl) && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">お知らせ</h2>
                      {store.newsText && (
                        <p className="text-muted-foreground leading-relaxed whitespace-pre-line mb-4">
                          {store.newsText}
                        </p>
                      )}
                      {store.newsImageUrl && (
                        <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-gray-100">
                          <Image
                            src={store.newsImageUrl}
                            alt="お知らせ"
                            fill
                            className="object-contain"
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* スペースオーナーへ一言 */}
                {store.messageToOwners && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">スペースオーナーへ一言</h2>
                      <p className="text-muted-foreground leading-relaxed whitespace-pre-line">
                        {store.messageToOwners}
                      </p>
                    </div>
                  </>
                )}

                {/* 出店時に大切にしていること */}
                {store.motto && (
                  <>
                    <Separator />
                    <div>
                      <h2 className="text-lg font-semibold mb-4">出店時に大切にしていること</h2>
                      <Badge variant="default" className="rounded-full px-4 py-2 text-sm">
                        {store.motto}
                      </Badge>
                    </div>
                  </>
                )}
              </div>

              {/* Sidebar */}
              <div className="lg:col-span-1">
                <div className="sticky top-24 space-y-6">
                  {/* Contact Card */}
                  <Card className="border-0 shadow-md rounded-2xl overflow-hidden">
                    <CardContent className="p-6">
                      <div className="flex items-center gap-4 mb-6">
                        <Avatar className="h-16 w-16">
                          <AvatarImage src={store.owner?.image || ""} />
                          <AvatarFallback className="bg-dusty-pink-light text-dusty-pink text-xl">
                            {store.name[0]}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <h3 className="font-semibold">{store.name}</h3>
                          <p className="text-sm text-muted-foreground">
                            {store.owner?.name || "オーナー"}
                          </p>
                        </div>
                      </div>

                      {store.owner && (
                        <Button className="w-full rounded-full mb-3" asChild>
                          <Link href="/messages">
                            <MessageCircle className="mr-2 h-4 w-4" />
                            メッセージを送る
                          </Link>
                        </Button>
                      )}

                      <Button
                        variant="outline"
                        className="w-full rounded-full mb-3"
                        onClick={handleToggleFavorite}
                        disabled={isFavoriteLoading}
                      >
                        <Heart className={`mr-2 h-4 w-4 ${isFavorite ? "fill-red-500 text-red-500" : ""}`} />
                        {isFavorite ? "お気に入り済み" : "お気に入り"}
                      </Button>

                      <Button
                        variant="outline"
                        className="w-full rounded-full"
                        onClick={handleShare}
                      >
                        <Share2 className="mr-2 h-4 w-4" />
                        シェアする
                      </Button>
                    </CardContent>
                  </Card>

                  {/* Back Link */}
                  <Link
                    href="/search?type=vendor"
                    className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    出店者一覧に戻る
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
