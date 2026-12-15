import { StarIcon } from "./components/StarIcon";
import Director from "./Director";
import {fetchDirectorCatalog,fetchDirectorPublication,type DirectorCard} from "./director-project-api";
import {Trip} from "./Trip";
import StudioPlayer from "./StudioPlayer";
import { ArcadePlayer } from "./ArcadePlayer";
import { RulesPlayer } from "./RulesPlayer";
import routeExample from '../../shared/space/yoda-route-example.json';
import { isSpaceRoute as validDemoRoute } from '../../shared/space/route';
import { SpaceIntro, SpaceThumb, spaceCard, yoCard, type SpaceDraftGame } from '../../quest-player/src/space/SpaceArt';
import { SpacePlayer } from '../../quest-player/src/space/SpacePlayer';
import { spaceGame } from '../../shared/space/space-game';
import type { SpaceRoute } from '../../shared/space/route';
import { YodaRoutePanel, yodaLink } from './components/YodaRoutePanel';
import { useCallback } from "react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { BearWalk } from "../../quest-player/src/BearWalk";
import { demoWalk } from "../../shared/walk/walk-game";
import type { WalkGame } from "../../shared/contracts/game";
import type { AnyGame, DraftGame, PublishedGame } from "./types";
import {
  THEMES,
  checkContentSafety,
  generateGame,
  GenerationProblem,
  loadCatalog,
  loadDemoCatalog,
  loadDraft,
  loadNickname,
  saveCatalog,
  saveDraft,
  saveNickname,
} from "./api";
import {
  ForestThumb,
  FoxMascot,
  type FoxMood,
} from "./components/FoxMascot";
import { DictationButton } from "./components/DictationButton";
import { appendDictation } from "./dictation";
import { SoundSettings } from "./components/SoundSettings";
import { GameIntro } from "./components/GameIntro";
import { GameOrnaments } from "./components/GameOrnaments";
import { HeroImageEditor } from "./components/HeroImageEditor";
import { useImageUrl } from "./components/SceneBackgroundEditor";
import { createHeroDraft, hasImageApi, type DraftAccess } from "./hero-api";
import { artSlots, completeWorkshopArt, type WorkshopArt } from "./workshop-art";
import type { CodexArtwork } from "./codex-workshop";
import { PublicationCorrections } from "./components/PublicationCorrections";
import { CreationWait } from "./components/CreationWait";
import { IdeaBuilder, randomIdea } from "./components/IdeaBuilder";
import { CubePlayer } from "./cubes/CubePlayer";
import { cubeGameFor, newCubeSession, readCubeSession, saveCubeSession } from "./cubes/session.mjs";
import type { CubeSelection, CubeSession } from "./cubes/session.mjs";
import { fetchPublicCatalog, fetchPublishedGame, hasPublicationApi, PublicationError, publishToCatalog, type PublicationFieldError } from "./publication-api";

const THEME_ICONS: Record<string, string> = {
  forest: "🌲",
  garden: "🌷",
  space: "🚀",
  sea: "🐙",
};

const CONFETTI_STARS = [
  {
    sym: "✦",
    color: "#ffc529",
    tx: "-74px",
    ty: "-58px",
    rot: "-120deg",
    delay: "0ms",
  },
  {
    sym: "★",
    color: "#f28530",
    tx: "76px",
    ty: "-64px",
    rot: "140deg",
    delay: "30ms",
  },
  {
    sym: "✧",
    color: "#fff5cc",
    tx: "-92px",
    ty: "-12px",
    rot: "-90deg",
    delay: "60ms",
  },
  {
    sym: "✦",
    color: "#e65b7a",
    tx: "90px",
    ty: "-16px",
    rot: "110deg",
    delay: "40ms",
  },
  {
    sym: "★",
    color: "#ffea70",
    tx: "-42px",
    ty: "-84px",
    rot: "180deg",
    delay: "20ms",
  },
  {
    sym: "✦",
    color: "#7bc67e",
    tx: "44px",
    ty: "-82px",
    rot: "-160deg",
    delay: "50ms",
  },
  {
    sym: "●",
    color: "#e8a748",
    tx: "-62px",
    ty: "34px",
    rot: "70deg",
    delay: "70ms",
  },
  {
    sym: "●",
    color: "#ffe5b8",
    tx: "64px",
    ty: "32px",
    rot: "-80deg",
    delay: "80ms",
  },
];

const localPreview = import.meta.env.MODE === "lab" && document.documentElement.hasAttribute("data-local-preview");

type Route = "home" | "create" | "catalog";
type CreateStep = "idea" | "workshop";
type PublishPayload = Pick<PublishedGame, "title" | "idea" | "themeId" | "authorNickname" | "game">;
type PendingPublication = { payload: PublishPayload; access: DraftAccess; attempt: number };

type PlaySession = {
  game: AnyGame;
  trip?: SpaceRoute;
  templateId?: string;
  heroPng?: Blob;
  title: string;
  description?: string;
  themeId?: string | null;
  identity?: string;
  idea?: string;
  started?: boolean;
};

const fireflyDemo: PlaySession = {
  game: demoWalk,
  title: "Тропа светлячка",
  themeId: "forest",
  description: "Найди ключ, зажги костёр и перейди озеро!",
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};

function CardArt({ game, id }: Pick<PlaySession, 'game'> & { id: string }) {
  const cover = 'cover' in game ? game.cover?.image : undefined;
  if (cover) return <img className="catalog-cover" src={cover} alt="" loading="lazy" />;
  if ('kind' in game) return <SpaceThumb yo={id === yoCard.id || game.kind === 'yoda-route'} />;
  const scene = game.stages[0]?.background;
  if (!scene) return <div className="catalog-cover-fallback"><ForestThumb /></div>;
  return <span className="published-cover" aria-hidden="true">
    <img className="catalog-cover" src={scene} alt="" loading="lazy" />
    {(game.hero.customSprite || game.hero.portrait) && <img className="published-cover-hero" src={game.hero.customSprite || game.hero.portrait} alt="" />}
  </span>;
}

export function App() {
  const [route, setRoute] = useState<Route>(localPreview ? "create" : "home");
  const [createStep, setCreateStep] = useState<CreateStep>("idea");

  const [nickname, setNickname] = useState<string>(() => loadNickname());
  const [nickModalOpen, setNickModalOpen] = useState(false);
  const [nickInput, setNickInput] = useState(() => loadNickname());
  const [nickError, setNickError] = useState("");
  const pendingPublishAfterNick = useRef(false);

  const [showCape, setShowCape] = useState(true);
  const [ideaFocused, setIdeaFocused] = useState(false);

  const [draft, setDraft] = useState<DraftGame>(() => loadDraft());
  const [ideaInput, setIdeaInput] = useState(() => (localPreview ? {idea:"", themeId:null} : { idea: draft.idea, themeId: draft.themeId }));
  const [cubeIdea, setCubeIdea] = useState<(CubeSelection & {idea:string}) | null>(null);
  const [cubePlay, setCubePlay] = useState<CubeSession | null>(null);
  const [lastCube, setLastCube] = useState(readCubeSession);
  const cubeMatch = cubeIdea && cubeIdea.idea === ideaInput.idea && cubeIdea.place === ideaInput.themeId
    ? cubeGameFor(cubeIdea) : null;
  const [openHints, setOpenHints] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationPhase, setGenerationPhase] = useState("");
  const [waitFireflies, setWaitFireflies] = useState(0);
  const catchWaitFirefly = (index: number) => setWaitFireflies((caught) => caught | (1 << index));
  const resetWaitGame = () => setWaitFireflies(0);
  const [genFlight, setGenFlight] = useState(false);
  const [problem, setProblem] = useState<GenerationProblem | null>(null);
  const [genError, setGenError] = useState<string | null>(null);
  const [isNodding, setIsNodding] = useState(false);
  const wasIdeaEmptyRef = useRef<boolean>(ideaInput.idea.trim().length === 0);
  const nodTimerRef = useRef<number | null>(null);

  const [showHeroEdit, setShowHeroEdit] = useState(false);

  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [publishFields, setPublishFields] = useState<PublicationFieldError[]>([]);
  const [publishRetry, setPublishRetry] = useState(false);
  const [pendingPublication, setPendingPublication] = useState<PendingPublication | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [confettiKey, setConfettiKey] = useState(0);

  const [catalog, setCatalog] = useState<PublishedGame[]>(() => hasPublicationApi || import.meta.env.MODE === "lab" ? loadDemoCatalog() : loadCatalog());
  const [searchQuery, setSearchQuery] = useState("");
  const [catalogMode, setCatalogMode] = useState<"games" | "heroes">("games");
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const [yodaId] = useState(yodaLink);
  const [showYodaForm, setShowYodaForm] = useState(() =>
    !!yodaId || new URLSearchParams(location.search).get('create') === 'yoda');
  const [campaign,setCampaign]=useState<import("../../shared/studio").Campaign|import("../../shared/expedition").Expedition|import("../../shared/director").Generated|null>(null);
  const [directorCards,setDirectorCards]=useState<DirectorCard[]>([]);
  const [directorPublished,setDirectorPublished]=useState(false);
  const [directorLinkError,setDirectorLinkError]=useState("");
  useEffect(()=>{
    if(route!=="home"&&route!=="catalog")return;
    if(!hasPublicationApi&&import.meta.env.MODE!=="lab")return;
    const controller=new AbortController();
    fetchDirectorCatalog(controller.signal).then(cards=>{if(!controller.signal.aborted)setDirectorCards(cards)}).catch(()=>{});
    return ()=>controller.abort();
  },[route,campaign]);
  async function openDirectorPublication(id:string,signal?:AbortSignal){
    setDirectorLinkError("");
    try{
      const data=await fetchDirectorPublication(id,signal);
      if(signal?.aborted)return;
      if(data?.project?.kind!=="director")throw Error("Invalid Director game");
      history.replaceState(null,"","?publishedDirector="+encodeURIComponent(id));
      setDirectorPublished(true);
      setCampaign(data.project);
    }catch{if(!signal?.aborted)setDirectorLinkError("Не удалось открыть опубликованную игру.");}
  }
  useEffect(()=>{
    const id=new URLSearchParams(location.search).get("publishedDirector");
    if(!id)return;
    const controller=new AbortController();
    void openDirectorPublication(id,controller.signal);
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    const id=new URLSearchParams(location.search).get("studio");
    if(import.meta.env.MODE!=="lab"||!id||!/^[a-f0-9]{64}$/.test(id))return;
    const controller=new AbortController();
    fetch("/api/studio/"+id+".json",{signal:controller.signal}).then(r=>r.ok?r.json():null).then(g=>{
      if(g?.id===id&&!controller.signal.aborted)setCampaign(g);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  const [arcade, setArcade] = useState<import("../../shared/arcade").Arcade | null>(null);
  const [playSession, setPlaySession] = useState<PlaySession | null>(() => {
    if (showYodaForm) return null;
    switch (new URLSearchParams(location.search).get('demo')) {
      case 'yo': return { ...yoCard, identity: yoCard.id };
      case 'mira': return { ...spaceCard, identity: spaceCard.id };
      case 'firefly': return fireflyDemo;
      default: return null;
    }
  });

  const acceptYodaRoute = useCallback((trip: SpaceRoute, id: string) => {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('yoda', id);
    history.replaceState(null, '', url.href);
    setShowYodaForm(false);
    setPlaySession({ game: spaceGame, title: trip.title, identity: id, themeId: 'space', idea: trip.goal, trip });
  }, []);

  function closeYodaEntry() {
    const url = new URL(location.href);
    for (const key of ['game', 'yoda', 'create', 'demo']) url.searchParams.delete(key);
    history.replaceState(null, '', url.href);
    setShowYodaForm(false);
    setPlaySession(null);
  }

  const [workshop, setWorkshop] = useState<{ id: string; artwork: WorkshopArt; pending: boolean; label: string; error: string } | null>(null);
  const codexArtwork = useRef<{id:string; paths:CodexArtwork} | null>(null);
  const runArt = useRef(0);
  const activeWorkshop = workshop?.id === draft.id ? workshop : null;
  const artwork = activeWorkshop?.artwork ?? {};
  const artworkReady = artSlots.every(([slot]) => Boolean(artwork[slot]));
  const sceneUrl = useImageUrl(artwork.background0?.png ?? null);
  const secondSceneUrl = useImageUrl(artwork.background1?.png ?? null);
  const item0Url = useImageUrl(artwork.item0?.png ?? null);
  const item1Url = useImageUrl(artwork.item1?.png ?? null);
  const generatedPlatform = useImageUrl(artwork.platform?.png ?? null);
  const generatedExit = useImageUrl(artwork.exit?.png ?? null);
  const generatedTarget = useImageUrl(artwork.target?.png ?? null);
  const heroChoice = artwork.hero ?? null;
  const chosenHeroUrl = useImageUrl(heroChoice?.png ?? null);
  const playHeroUrl = useImageUrl(playSession?.heroPng ?? null);
  const workshopTitle = draft.title;
  const sceneAccess = useRef<{ id: string; promise: Promise<DraftAccess> } | null>(null);
  const playerRoot = useRef<HTMLDivElement>(null);

  function startPlaying(session: PlaySession) {
    setPlaySession({ ...session, started: true });
    const root = playerRoot.current;
    if (!root?.requestFullscreen) return;
    const touchScreen = matchMedia("(pointer: coarse)").matches;

    void root
      .requestFullscreen({ navigationUI: "hide" })
      .then(async () => {
        if (
          touchScreen &&
          document.fullscreenElement === root &&
          root.querySelector(".bear-quest")
        ) {
          await (screen.orientation as LockableOrientation | undefined)?.lock?.(
            "landscape",
          );
        }
      })
      .catch(() => {
        /* The game can also run within the browser viewport. */
      });
  }

  function returnToIntro(session: PlaySession) {
    setPlaySession({ ...session, started: false });
    if (document.fullscreenElement === playerRoot.current)
      void document.exitFullscreen().catch(() => {});
  }

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  useEffect(() => {
    if (!hasPublicationApi && import.meta.env.MODE !== "lab") saveCatalog(catalog);
  }, [catalog]);

  useEffect(() => {
    if ((route !== "catalog" && route !== "home") || !hasPublicationApi) return;
    let active = true;
    setCatalogError("");
    void fetchPublicCatalog()
      .then((games) => {
        if (active) setCatalog([...games, ...loadDemoCatalog()]);
      })
      .catch(() => {
        if (active) setCatalogError("");
      });
    return () => { active = false; };
  }, [route]);

  useEffect(() => {
    const isEmpty = ideaInput.idea.trim().length === 0;
    if (isEmpty) {
      wasIdeaEmptyRef.current = true;
      return;
    }
    if (wasIdeaEmptyRef.current) {
      wasIdeaEmptyRef.current = false;
      setIsNodding(true);
      if (nodTimerRef.current !== null) window.clearTimeout(nodTimerRef.current);
      nodTimerRef.current = window.setTimeout(() => {
        setIsNodding(false);
        nodTimerRef.current = null;
      }, 600);
    }
  }, [ideaInput.idea]);

  useEffect(() => () => {
    if (nodTimerRef.current !== null) window.clearTimeout(nodTimerRef.current);
  }, []);

  useEffect(() => {
    setGenFlight(false);
    if (!generating) return;
    const flightTimer = window.setTimeout(() => setGenFlight(true), 600);
    return () => window.clearTimeout(flightTimer);
  }, [generating]);

  useEffect(() => {
    if (showHeroEdit && route === "create") {
      document.querySelector(".hero-image-editor")?.scrollIntoView({block:"start"});
    }
  },[showHeroEdit,route]);

    const visibleDirectorCards=catalogMode==="games"&&selectedTheme===null
      ? directorCards.filter(card=>!searchQuery.trim()||(card.title+" "+card.nickname).toLowerCase().includes(searchQuery.trim().toLowerCase())) : [];
  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [spaceCard, yoCard, ...catalog].filter((item) => {
      if (catalogMode === "heroes" && (!/^[a-f0-9-]{36}$/.test(item.id) || "kind" in item.game || !item.game.hero.customSprite)) return false;
      if (selectedTheme && item.themeId !== selectedTheme) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.idea.toLowerCase().includes(q) ||
        item.authorNickname.toLowerCase().includes(q) ||
        item.heroName.toLowerCase().includes(q)
      );
    });
  }, [catalog, searchQuery, selectedTheme, catalogMode]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [route, createStep]);

  useEffect(() => {
    if (!nickModalOpen && !filterDrawerOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (nickModalOpen) {
        pendingPublishAfterNick.current = false;
        setNickModalOpen(false);
      }
      if (filterDrawerOpen) setFilterDrawerOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nickModalOpen, filterDrawerOpen]);

  function openNickModal() {
    setNickInput(nickname);
    setNickError("");
    setNickModalOpen(true);
  }

  function submitNickname(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nickInput.trim();
    if (trimmed.length < 2 || trimmed.length > 20) {
      setNickError(
        "Придумай никнейм от 2 до 20 символов (без почты и телефона).",
      );
      return;
    }
    const safety = checkContentSafety(trimmed);
    if (safety) {
      setNickError(safety);
      return;
    }
    setNickname(trimmed);
    saveNickname(trimmed);
    setNickModalOpen(false);
    setNickError("");
    if (pendingPublishAfterNick.current) {
      pendingPublishAfterNick.current = false;
      void handlePublish(trimmed);
    }
  }

  function updateIdea(idea: string, themeId: string | null, cubes?: CubeSelection) {
    setCubeIdea(cubes ? {...cubes,idea} : null);
    setProblem(null);
    setGenError(null);
    setIdeaInput({ idea, themeId });
  }

  function accessFor(candidate: DraftGame) {
    const cached = sceneAccess.current;
    if (cached?.id === candidate.id) return cached.promise;
    const promise = createHeroDraft(candidate);
    sceneAccess.current = { id: candidate.id, promise };
    void promise.catch(() => {
      if (sceneAccess.current?.promise === promise) sceneAccess.current = null;
    });
    return promise;
  }

  async function drawWorkshop(candidate: DraftGame, existing: WorkshopArt = {}) {
    if ("kind" in candidate.game) return;
    const run = ++runArt.current;
    const isCurrent = () => runArt.current === run;
    const update = (artwork: WorkshopArt, pending: boolean, label = "", error = "") => {
      if (isCurrent()) setWorkshop({ id: candidate.id, artwork, pending, label, error });
    };
    update(existing, true, "Готовим рисунки");
    try {
      const session = await accessFor(candidate);
      const saved = codexArtwork.current?.id === candidate.id ? codexArtwork.current.paths : undefined;
      const result = await completeWorkshopArt(session, candidate.game.hero.name, existing,
        (_done, label, artwork) => update(artwork, true, label), isCurrent, saved);
      update(result.artwork, false, "", result.error);
    } catch (error) {
      update(existing, false, "", error instanceof Error ? error.message : "Не удалось подключиться к серверу рисунков.");
    }
  }

  async function handleGenerate() {
    if (generating || activeWorkshop?.pending) return;
    const idea = ideaInput.idea.trim();
    if (!idea) {
      setGenError("Сначала напиши идею или выбери подсказку.");
      return;
    }
    if (cubeMatch) {
      const session = newCubeSession(cubeMatch.id,lastCube);
      if (saveCubeSession(session)) setLastCube(session);
      setCubePlay(session);
      return;
    }
    if (!hasImageApi()) {
      setGenError("Мастерская сейчас отдыхает. Попробуй чуть позже или сыграй в готовые игры на главной!");
      return;
    }
    setGenerating(true);
    setGenerationPhase(localPreview ? "Проверяем идею" : import.meta.env.MODE === "lab" ? "Создаём игру и проверяем управление · до 10 минут" : "");
    resetWaitGame();
    setProblem(null);
    setGenError(null);
    setPublishNotice(null);
    setPublishError(null);
    setPublishFields([]);
    setPublishRetry(false);
    setPendingPublication(null);
    setShowHeroEdit(false);
    try {
      const generated = await generateGame({ idea, themeId: ideaInput.themeId ?? undefined, templateId: "walk-v1" }, setGenerationPhase);
      if ("campaign" in generated){ history.replaceState(null,"","?studio="+generated.campaign.id); setDirectorPublished(false);setCampaign(generated.campaign);return;}
      if ("arcade" in generated) { setArcade(generated.arcade); return; }
      const { game, templateId, codex } = generated;
      if (!("kind" in game) && game.rules && !codex) {
        setPlaySession({game, title:game.rules.title, started:true});
        return;
      }
      if ("kind" in game || (!codex && !game.artBrief)) throw new Error("Сервер не вернул план иллюстраций. Перезапусти Node и попробуй снова.");
      const next = {
        ...draft, templateId, id: "draft-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
        idea, themeId: ideaInput.themeId, title: codex?.title || game.stages[0]?.title || "Моя игра",
        game, updatedAt: new Date().toISOString(),
      };
      codexArtwork.current = codex ? {id:next.id, paths:codex.artwork} : null;
      if (codex) sceneAccess.current = {id:next.id, promise:Promise.resolve(codex.access)};
      setDraft(next);
      setCreateStep("workshop");
      void drawWorkshop(next);
    } catch (err) {
      setProblem(err instanceof GenerationProblem ? err : null);
      setGenError(err instanceof Error ? err.message : "Не получилось создать игру. Попробуй ещё раз.");
    } finally {
      setGenerating(false);
    }
  }

  function workshopGame(share: boolean): WalkGame {
    if ("kind" in draft.game) throw new Error("Expected walk-v1");
    const game = structuredClone(draft.game);
    const asset = (slot: keyof WorkshopArt, url: string) => {
      const piece = artwork[slot];
      return piece ? (share ? piece.path : url || undefined) : undefined;
    };
    const [first, second] = game.stages;
    first.background = asset("background0", sceneUrl) || first.background;
    second.background = asset("background1", secondSceneUrl) || second.background;
    first.item.image = asset("item0", item0Url) || first.item.image;
    second.item.image = asset("item1", item1Url) || second.item.image;
    first.platform.image = asset("platform", generatedPlatform) || first.platform.image;
    const exit = asset("exit", generatedExit);
    if (exit) first.target.closedImage = first.target.openImage = exit;
    const target = asset("target", generatedTarget);
    if (target) second.target.closedImage = second.target.openImage = target;
    if (share && heroChoice) game.hero.customSprite = heroChoice.path;
    return game;
  }

  async function submitPublication(payload: PublishPayload, access: DraftAccess) {
    if (publishing) return;
    setPublishing(true);
    setPublishNotice(null);
    setPublishError(null);
    setPublishRetry(false);
    setPendingPublication((old) => ({ payload, access, attempt: (old?.attempt ?? 0) + 1 }));
    try {
      const publishedGame = await publishToCatalog(payload, access);
      setCatalog((previous) => [publishedGame, ...previous.filter((game) => game.id !== publishedGame.id)]);
      setPublishFields([]);
      setPendingPublication(null);
      setPublishNotice("Игра опубликована в общем каталоге.");
      setConfettiKey((k) => k + 1);
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "Не удалось опубликовать игру.");
      setPublishFields(error instanceof PublicationError ? error.fields : []);
      setPublishRetry(error instanceof PublicationError && error.retryable);
    } finally {
      setPublishing(false);
    }
  }

  async function handlePublish(nickOverride?: string) {
    if (publishing || !artworkReady) return;
    const activeNick = (typeof nickOverride === "string" ? nickOverride : nickname).trim();
    if (!activeNick) {
      pendingPublishAfterNick.current = true;
      openNickModal();
      return;
    }
    if (!hasPublicationApi) {
      setPublishError("Редактор не подключён к серверу публикаций.");
      return;
    }
    try {
      await submitPublication({ title: workshopTitle, idea: draft.idea.trim(), themeId: draft.themeId,
        authorNickname: activeNick, game: workshopGame(true) }, await accessFor(draft));
    } catch {
      setPublishError("Не удалось открыть серверный черновик. Игра не опубликована.");
    }
  }


  async function openCatalogGame(item: Pick<PublishedGame, "id" | "title" | "idea" | "themeId"> & { game: PlaySession["game"] }) {
    try {
      const current = hasPublicationApi && /^[a-f0-9-]{36}$/.test(item.id)
        ? await fetchPublishedGame(item.id) : item;
      setPlaySession({
        game: current.game, title: current.title, identity: current.id,
        idea: current.idea, themeId: current.themeId,
      });
    } catch {
      setCatalogError("Не удалось открыть опубликованную игру. Попробуй ещё раз.");
    }
  }

  const mascotMood: FoxMood = generating
    ? (genFlight ? 'flight' : 'ponder')
    : genError
      ? "retry"
      : publishNotice
        ? 'celebrate'
        : isNodding
          ? 'head-nod'
          : 'head-only';

  const mascotSpeech = genError
    ? "Ой, звёздочка ускользнула! Твоя идея на месте — попробуем ещё раз?"
    : createStep === "idea"
      ? ideaFocused
        ? "Ого, интересная идея! Дописывай, я внимательно слушаю…"
        : "Кто твой герой и что он хочет сделать?"
      : publishNotice
        ? publishNotice
        : "Игра готова! Проверь её и поделись с друзьями.";

  if (cubePlay) return <CubePlayer session={cubePlay} back={()=>setCubePlay(null)} />;
  if (campaign && "kind" in campaign && campaign.kind==="director")
    return <Director game={campaign} back={()=>{history.replaceState(null,"",location.pathname);setCampaign(null);setDirectorPublished(false)}} update={import.meta.env.MODE==="lab"&&!directorPublished?game=>{
      history.replaceState(null,"","?studio="+game.id);setCampaign(game);
    }:undefined}/>;
  if (campaign && "kind" in campaign) return <Trip game={campaign} back={()=>{history.replaceState(null,"",location.pathname);setCampaign(null)}}/>;
  if (campaign) return <StudioPlayer game={campaign} back={()=>{history.replaceState(null,"",location.pathname);setCampaign(null)}}/>;
  if (arcade) return <ArcadePlayer plan={arcade} back={() => setArcade(null)} />;
  if (playSession) {
    const game = playSession.game;
    if (!("kind" in game) && game.rules) return <RulesPlayer rules={game.rules} background={import.meta.env.MODE==="lab"?undefined:game.stages[0].background} back={()=>setPlaySession(null)} />;
    const onBack = () => returnToIntro(playSession);
    const yodaTrip: SpaceRoute | undefined = playSession.trip
      ?? ('kind' in game && game.kind === 'yoda-route' ? game : undefined)
      ?? (playSession.identity === yoCard.id && validDemoRoute(routeExample.game) ? routeExample.game : undefined);
    const yo = Boolean(yodaTrip) || playSession.identity === yoCard.id;
    const onPlan = yo ? () => {
      closeYodaEntry();
      setShowYodaForm(true);
    } : undefined;
    const intro = { onBack: closeYodaEntry, onPlay: () => startPlaying(playSession) };

    const isSpace = yo || playSession.templateId === 'space-v1' || ('kind' in game && game.kind === 'space');
    const spaceDraft: SpaceDraftGame | undefined = !yo && isSpace && 'kind' in game && game.kind === 'space'
      ? (game as SpaceDraftGame)
      : undefined;
    const storyStageTitle = 'stages' in game && Array.isArray(game.stages)
      ? game.stages[0]?.title ?? ''
      : '';

    return (
      <div ref={playerRoot} className="game-player-shell">
        {playSession.started && (
          <GameOrnaments
            themeId={playSession.themeId}
            identity={playSession.identity ?? playSession.title}
            story={`${playSession.idea ?? ""} ${playSession.title} ${storyStageTitle}`}
          />
        )}
        {isSpace ? (
          playSession.started ? (
            <SpacePlayer yo={yo} trip={yodaTrip} game={spaceDraft} fullscreenRoot={playerRoot} onBack={onBack} />
          ) : (
            <SpaceIntro {...intro} yo={yo} trip={yodaTrip} onPlan={onPlan} game={spaceDraft} title={playSession.title} description={playSession.description} />
          )
        ) : playSession.started ? (
          <BearWalk
            game={game as WalkGame}
            heroPng={playSession.heroPng}
            landscape
            fullscreenRoot={playerRoot}
            onBack={onBack}
          />
        ) : (
          <GameIntro
            game={game as WalkGame}
            heroSpriteUrl={playHeroUrl || undefined}
            title={playSession.title}
            description={playSession.description}
            {...intro}
          />
        )}
      </div>
    );
  }

  if (showYodaForm) {
    return (
      <div className="storybook-shell">
        <YodaRoutePanel initialId={yodaLink()} onReady={acceptYodaRoute} onBack={closeYodaEntry} />
      </div>
    );
  }

  const illustrations: Record<string, [string,string]> = {
    forest: ["forest/terrain", "bear"], garden: ["forest/finale", "cat"],
    sea: ["reef/scene-2", "octopus-0"], space: ["orbit/terrain", "cat"],
  };
  const [scene, character] = illustrations[ideaInput.themeId ?? ""] ?? ["forest/terrain", "fox"];
  const homeCards = [...catalog.filter(c => !c.id.startsWith("demo-")), ...loadDemoCatalog().slice(0,1), spaceCard, yoCard];
  const navigation = <>
    {(["home","create","catalog"] as const).map((page,i)=>
      <button key={page} type="button" aria-current={page === route ? "page" : undefined}
        onClick={()=>setRoute(page)}>
        <StarIcon name={i === 0 ? "home" : i === 1 ? "add" : "grid"} />
        {["Главная","Создать","Каталог"][i]}
      </button>)}
  </>;
  const worlds = <div className="worlds">
    {[...THEMES.map(t => t.id), "surprise"].map(key=>{
      const theme = THEMES.find(t=>t.id === key);
      const selected = route === "create" && ideaInput.themeId === key;
      return <button type="button" key={key} className={"world-tile w-" + (theme && !Object.hasOwn(illustrations,key) ? "forest" : key)}
        aria-pressed={selected} onClick={()=>{
          if (!theme) {
            const next = randomIdea();
            updateIdea(next.idea,next.themeId);
          } else if (route === "home" || !ideaInput.idea.trim() || THEMES.some(t=>t.idea === ideaInput.idea)) {
            updateIdea(theme.idea,theme.id);
          } else updateIdea(ideaInput.idea,selected ? null : theme.id);
          setCreateStep("idea");
          setRoute("create");
        }}>
        <span><img src={"/ui/"+(theme && !Object.hasOwn(illustrations,key) ? "forest" : key)+".svg"} alt=""/>{selected && <StarIcon name="tick"/>}</span>
        {theme?.badge || "Сюрприз"}
      </button>;
    })}
  </div>;

  return (
    <div className={"storybook-shell night page-" + route}>
      <header className="flight-bar">
        <button type="button" className="flight-logo" onClick={()=>setRoute("home")}>
          <img alt="" src="/ui/logo.svg" />Игролёт
        </button>
        <nav className="large-tabs" aria-label="Основное меню">{navigation}</nav>
        <div className="flight-tools">
          <SoundSettings />
          <button type="button" aria-label={nickname ? "Мой ник " + nickname : "Выбрать ник"} className="avatar" onClick={openNickModal}>
            {nickname ? nickname.slice(0,2) : <img alt="" src="/quest-art/storybook/hero/cat.webp" />}
          </button>
        </div>
      </header>

      <main id="app" tabIndex={-1}>
        {route === "home" && (
          <div className="screen-fade" key="screen-home">
            <section className="takeoff">
              <div className="starlight" aria-hidden="true"><i>✦</i><i>✦</i><i>✦</i><i>✦</i><i>✦</i></div>
              <h1>Придумай<br/>свою игру!</h1>
              <div className="pilot">
                <FoxMascot mood={showCape ? "cape-stars" : "happy"} size="hero"
                  preload={["happy","cape-stars"]} onTap={()=>setShowCape(v=>!v)}/>
              </div>
              <button type="button" className="gold-cta" onClick={()=>{
                setCreateStep("idea");
                setRoute("create");
              }}><StarIcon name="wand"/>Создать игру</button>
            </section>
            <h2 className="shelf-title">Выбери мир</h2>
            {worlds}
            <div className="shelf-row">
              <h2 className="shelf-title">Мои игры</h2>
              <button type="button" onClick={()=>{setCatalogMode("games");setSelectedTheme(null);setSearchQuery("");setRoute("catalog")}}>Все игры <StarIcon name="right"/></button>
            </div>

            {directorLinkError&&<p className="error-text" role="alert">{directorLinkError}</p>}
            {catalogError && <p className="error-text" role="alert">{catalogError}</p>}
            {directorCards.length>0&&<div className="shelf-row">
              <h2 className="shelf-title">Игры из мастерской</h2>
              <button type="button" onClick={()=>{setCatalogMode("games");setSelectedTheme(null);setSearchQuery("");setRoute("catalog")}}>Открыть каталог <StarIcon name="right"/></button>
            </div>}
            <div className="game-shelf">
              {homeCards.slice(0,3).map(card => (
                <button type="button" className="shelf-game" key={card.id} onClick={() => void openCatalogGame(card)}>
                  <span className="shelf-cover">
                    {card.id === "demo-firefly"
                      ? <img src="/quest-art/firefly-cover-scene.webp" alt="" />
                      : <CardArt game={card.game} id={card.id} />}
                    <i><StarIcon name="play"/></i>
                  </span>
                  <strong>{card.title}</strong><small>Играть</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {route === "create" && (
          <div className="screen-fade" key={`screen-create-${createStep}`}>
            <div className="waypoint">
              <button type="button" aria-label="Назад" onClick={()=>createStep === "workshop" ? setCreateStep("idea") : setRoute("home")}><StarIcon name="back"/></button>
              <h1>{createStep === "workshop" ? "Мастерская" : generating ? "Создаём игру" : "Твоя идея"}</h1>
            </div>
            {generating ? (
              <CreationWait caught={waitFireflies} onCatch={catchWaitFirefly} onReset={resetWaitGame} phase={generationPhase} mood={genFlight ? "flight" : "ponder"} />
            ) : (
              <>
                <div className="mascot-banner" role="status">
                  <div className="mascot-badge">
                    <FoxMascot mood={mascotMood} size="mini" mirror preload={['head-nod']} />
                    {confettiKey > 0 && publishNotice && (
                      <div
                        className="confetti-burst"
                        key={confettiKey}
                        aria-hidden="true"
                      >
                        {CONFETTI_STARS.map((c, idx) => (
                          <span
                            key={idx}
                            style={
                              {
                                color: c.color,
                                "--tx": c.tx,
                                "--ty": c.ty,
                                "--rot": c.rot,
                                animationDelay: c.delay,
                              } as CSSProperties
                            }
                          >
                            {c.sym}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="mascot-bubble">{mascotSpeech}</p>
                </div>

                {createStep === "idea" ? (
                  <section className="new-idea">
                    <div className="note">
                      <div className="idea-scene">
                        <img src={"/quest-art/storybook/" + scene + ".webp"} alt=""/>
                        <img src={"/quest-art/storybook/hero/" + character + ".webp"} alt=""/>
                      </div>
                      <textarea id="idea" rows={3} maxLength={500} aria-label="Опиши игру"
                        aria-invalid={problem?.paths.includes("idea") || undefined}
                        aria-describedby={genError ? "generation-error" : undefined} value={ideaInput.idea}
                        placeholder="Например, лисёнок ищет ключ в волшебном лесу…"
                        onFocus={()=>setIdeaFocused(true)} onBlur={()=>setIdeaFocused(false)}
                        onChange={e=>updateIdea(e.target.value,ideaInput.themeId)} />
                      <div className="idea-tools">
                        <DictationButton field="idea" disabled={generating} onText={text=>{
                          setGenError(null);
                          setCubeIdea(null);
                          setIdeaInput(prev=>({...prev, idea:appendDictation(prev.idea,text,500)}));
                        }}/>
                        <button type="button" className="cubes" aria-expanded={openHints} onClick={()=>setOpenHints(v=>!v)}>
                          <StarIcon name="cube"/>{openHints ? "Свернуть" : "Из кубиков"}
                        </button>
                      </div>
                      {openHints && <IdeaBuilder onBuild={updateIdea}/>}
                      {cubeMatch && <p className="cube-preview-note">Пробный режим: {cubeMatch.title}. Уровень соберётся из кубиков без ИИ.</p>}
                      {openHints && cubeIdea && !cubeMatch && <p className="cube-preview-note">Для этой тройки используем обычную мастерскую.</p>}
                    </div>
                    <h2 className="shelf-title">Мир игры</h2>
                    {worlds}
                    {genError && (
                      <div className="error-box" role="alert">
                        <p id="generation-error">{genError}</p>
                        {problem?.stage === "model" && problem.paths.length > 0 && (
                          <details>
                            <summary>Какие поля ответа модели не прошли проверку</summary>
                            {problem.paths.map(path => <div key={path}>{path}</div>)}
                          </details>
                        )}
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={problem?.stage==="idea" ? ()=>document.getElementById("idea")?.focus() : handleGenerate}> {problem?.stage==="idea" ? "Изменить идею" : "Повторить"}
                        </button>
                      </div>
                    )}

                    {import.meta.env.MODE==="lab" && <p>Игра откроется сразу, без публикации</p>}
                    <div className="editor-actions">
                      <button
                        type="button"
                        className="gold-cta"
                        disabled={generating || activeWorkshop?.pending}
                        onClick={handleGenerate}
                      >
                        <StarIcon name="wand"/>Создать игру
                      </button>
                      {lastCube && <button type="button" className="ghost-link" disabled={generating}
                        onClick={()=>setCubePlay(lastCube)}>Открыть последний уровень из кубиков</button>}
                      {(artworkReady || activeWorkshop?.pending || "kind" in draft.game) && (
                        <button
                          type="button"
                          className="ghost-link"
                          onClick={() => setCreateStep("workshop")}
                        >
                          Открыть текущий черновик («{draft.title}») →
                        </button>
                      )}
                    </div>
                  </section>
                ) : "kind" in draft.game ? (
                  <section className="draft-hero-card">
                    {draft.game.cover?.image ? <img className="draft-cover" src={draft.game.cover.image} alt="" /> : <SpaceThumb />}
                    <h2>{draft.title}</h2>
                    <button type="button" className="generate-button" onClick={() => setPlaySession({ ...draft, identity: draft.id, description: "goal" in draft.game ? draft.game.goal : undefined })}>&#9654; {draft.title}</button>
                    <button type="button" className="ghost-link" onClick={() => setCreateStep("idea")}>Назад</button>
                  </section>
                ) : (
                  <section className="workshop-stack">
                    {!artworkReady && (activeWorkshop?.pending
                      ? <CreationWait caught={waitFireflies} onCatch={catchWaitFirefly} onReset={resetWaitGame}
                          drawing={{ done: Object.keys(artwork).length, total: artSlots.length, subject: activeWorkshop.label,
                            foreground: chosenHeroUrl, landscape: sceneUrl }} />
                      : <section className="draft-hero-card" aria-live="polite">
                          <h2>Рисунки пока не готовы</h2>
                          <p>{Object.keys(artwork).length} из {artSlots.length} рисунков готовы.</p>
                          <p>{activeWorkshop?.error || "Чтобы открыть игру, нужно закончить рисунки."}</p>
                          {(draft.game.artBrief || codexArtwork.current?.id === draft.id)
                            ? <button type="button" className="generate-button" onClick={() => void drawWorkshop(draft, artwork)}>{codexArtwork.current?.id === draft.id ? "Загрузить рисунки снова" : "Дорисовать недостающее"}</button>
                            : <button type="button" className="generate-button" onClick={() => setCreateStep("idea")}>Создать игру заново</button>}
                        </section>
                    )}
                    {artworkReady && <>
                    <article
                      className="draft-hero-card"
                    >
                      {draft.game.cover?.image || sceneUrl || draft.game.stages[0]?.background ? (
                        <img
                          className="draft-cover"
                          src={draft.game.cover?.image || sceneUrl || draft.game.stages[0].background}
                          alt=""
                        />
                      ) : (
                        <ForestThumb />
                      )}
                      <div className="draft-meta">
                        <span className="category">
                          <i />
                          Черновик готов
                        </span>
                        <h1>{workshopTitle}</h1>
                        <button
                          type="button"
                          className="hero-portrait-btn"
                          onClick={() => setShowHeroEdit((open) => !open)}
                          aria-expanded={showHeroEdit}
                        >
                          {(chosenHeroUrl || draft.game.hero.neutralFace || draft.game.hero.portrait) && (
                            <img
                              src={chosenHeroUrl || draft.game.hero.neutralFace || draft.game.hero.portrait}
                              alt={chosenHeroUrl ? "Выбранный герой" : ""}
                            />
                          )}
                          <span className="hero-portrait-copy">
                            <span>Герой: <strong>{draft.game.hero.name}</strong></span>
                            <small>{showHeroEdit ? "▲ Скрыть редактор" : "✏️ Нажми, чтобы изменить"}</small>
                          </span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className="try-button"
                        onClick={() =>
                          setPlaySession({
                            game: workshopGame(false),
                            heroPng: heroChoice?.png,
                            title: workshopTitle || "Черновик",
                            description: sceneUrl ? draft.idea : undefined,
                            identity: draft.id,
                            idea: draft.idea,
                            themeId: draft.themeId,
                          })
                        }
                      >
                        <span>Попробовать игру</span>
                        <span aria-hidden="true">▶</span>
                      </button>
                    </article>

                    <section className="draft-hero-card">
                      <h2>Как выглядит твоя игра</h2>
                      <figure>
                        <img className="draft-cover" src={secondSceneUrl} alt="Иллюстрация второй сцены" />
                        <figcaption>{draft.game.stages[1].title}</figcaption>
                      </figure>
                      <div className="workshop-art-grid">
                        {([[item0Url, draft.game.stages[0].item.name], [item1Url, draft.game.stages[1].item.name],
                            [generatedPlatform, "Платформа"], [generatedExit, "Выход"], [generatedTarget, "Финальная цель"]] as const)
                          .map(([url, name]) => <figure className="workshop-art-slot" key={url || name}>
                            <img src={url} alt="" width={72} height={72} />
                            <figcaption>{name}</figcaption>
                          </figure>)}
                      </div>
                      {!showHeroEdit && <button type="button" className="secondary-btn" onClick={() => setShowHeroEdit(true)}>✏️ Изменить героя</button>}
                    </section>
                    {showHeroEdit && <HeroImageEditor
                      key={draft.id} draft={draft} getAccess={() => accessFor(draft)} current={heroChoice}
                      onClose={() => setShowHeroEdit(false)}
                      onChoose={(picture) => {
                        setWorkshop((old) => old?.id === draft.id
                          ? { ...old, artwork: { ...old.artwork, hero: picture } } : old);
                        setShowHeroEdit(false);
                        setPublishError(null);
                        setPublishFields([]);
                        setPublishRetry(false);
                        setPendingPublication(null);
                      }}
                    />}

                    <section className="publish-card">
                      {publishError && (
                        <p className="error-text" role="alert">
                          {publishError}
                        </p>
                      )}
                      {publishFields.length > 0 && pendingPublication && (
                        <PublicationCorrections key={pendingPublication.attempt} fields={publishFields}
                          original={pendingPublication.payload} busy={publishing}
                          onSubmit={(corrected) => void submitPublication(corrected, pendingPublication.access)} />
                      )}
                      {publishRetry && pendingPublication && !publishFields.length && (
                        <button type="button" className="secondary-btn" disabled={publishing}
                          onClick={() => void submitPublication(pendingPublication.payload, pendingPublication.access)}>Повторить отправку</button>
                      )}
                      {publishNotice && (
                        <div className="success-box" role="status">
                          <p>{publishNotice}</p>
                          <button
                            type="button"
                            className="catalog-pill-btn"
                            onClick={() => setRoute("catalog")}
                          >
                            Открыть в каталоге →
                          </button>
                        </div>
                      )}
                      {!publishFields.length && !publishRetry && !publishNotice && <button
                        type="button" className="publish-btn" disabled={publishing} onClick={() => void handlePublish()}
                      >
                        {publishing ? "Проверяем игру…" : "Опубликовать игру в каталог"}
                      </button>}
                    </section>
                    </>}
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {route === "catalog" && (
          <div className="screen-fade" key="screen-catalog">
            <div className="waypoint">
              <button type="button" aria-label="На главную" onClick={()=>setRoute("home")}><StarIcon name="back"/></button>
              <h1>Каталог</h1>
            </div>
            <div className="catalog-mode-switch" role="group" aria-label="Что показывать в каталоге">
              <button type="button" aria-pressed={catalogMode === "games"} className={catalogMode === "games" ? "active" : undefined} onClick={() => setCatalogMode("games")}>🎮 Игры</button>
              <button type="button" aria-pressed={catalogMode === "heroes"} className={catalogMode === "heroes" ? "active" : undefined} onClick={() => setCatalogMode("heroes")}>🐾 Герои</button>
            </div>

            <div className="catalog-toolbar">
              <input
                type="search"
                className="catalog-search"
                value={searchQuery}
                placeholder={catalogMode === "games" ? "Найти игру…" : "Найти героя…"}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button
                type="button"
                className="filter-toggle"
                onClick={() => setFilterDrawerOpen(true)}
              >
                Фильтр{selectedTheme ? " • 1" : ""}
              </button>
            </div>

            <div
              className="quick-themes"
              role="group"
              aria-label="Быстрый фильтр по темам"
            >
              <button
                type="button"
                className={selectedTheme === null ? "active" : undefined}
                onClick={() => setSelectedTheme(null)}
              >
                Все
              </button>
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={selectedTheme === theme.id ? "active" : undefined}
                  onClick={() =>
                    setSelectedTheme(
                      selectedTheme === theme.id ? null : theme.id,
                    )
                  }
                >
                  <span aria-hidden="true">{THEME_ICONS[theme.id] ?? "✦"}</span>{" "}
                  {theme.badge}
                </button>
              ))}
            </div>

            {directorLinkError&&<p className="error-text" role="alert">{directorLinkError}</p>}
            {catalogError && <p className="error-text" role="alert">{catalogError}</p>}
            <div className="catalog-grid">
              {visibleDirectorCards.map(card=><article className="catalog-card director-catalog-card" key={card.id}>
                <div className="catalog-card-body"><small>Мастерская · {card.dimension.toUpperCase()}</small><h2>{card.title}</h2><p>@{card.nickname}</p>
                  <button type="button" className="round-play" aria-label={`Запустить «${card.title}»`} onClick={()=>void openDirectorPublication(card.id)}>▶</button>
                </div>
              </article>)}
              {directorLinkError&&<p className="error-text" role="alert">{directorLinkError}</p>}
              {filteredCatalog.length === 0 && visibleDirectorCards.length === 0 ? (
                <div className="empty-catalog-card">
                  <div className="mascot-badge">
                    <FoxMascot mood="retry" size="mini" mirror />
                  </div>
                  <p>
                    {catalogMode === "heroes"
                      ? "Такого героя пока нет. Попробуй другое имя."
                      : "Такую игру пока никто не собрал — попробуй сбросить фильтры или придумай её первым!"}
                  </p>
                  <div className="preview-buttons">
                    {(selectedTheme || searchQuery || catalogMode === "heroes") && (
                      <button
                        type="button"
                        className="secondary-btn"
                        onClick={() => {
                          setSelectedTheme(null);
                          setSearchQuery("");
                          setCatalogMode("games");
                        }}
                      >
                        Показать все игры
                      </button>
                    )}
                    <button
                      type="button"
                      className="accept-btn"
                      onClick={() => {
                        setCreateStep("idea");
                        setRoute("create");
                      }}
                    >
                      ✦ Создать игру
                    </button>
                  </div>
                </div>
              ) : (
                filteredCatalog.map((item, idx) => {
                  const themeLabel = THEMES.find((t) => t.id === item.themeId)?.badge ?? 'Своя тема';
                  const themeIcon = item.themeId ? THEME_ICONS[item.themeId] ?? '✦' : '✦';
                  const heroSprite = "kind" in item.game ? undefined : item.game.hero.customSprite;
                  return (
                    <article
                      className="catalog-card catalog-card-clickable stagger-item"
                      style={{ "--stagger": idx } as CSSProperties}
                      key={item.id}
                      onClick={() => void openCatalogGame(item)}
                    >
                      <div className="catalog-card-media">
                        {catalogMode === "heroes" && heroSprite ? (
                          <img className="catalog-cover" src={heroSprite} alt={item.heroName}
                            loading="lazy" style={{ objectFit: "contain", background: "#f6eafa" }} />
                        ) : <CardArt game={item.game} id={item.id} />}
                        <span className="theme-badge">{themeIcon} {themeLabel}</span>
                      </div>
                      <div className="catalog-card-body">
                        <h2>{catalogMode === "heroes" ? item.heroName : item.title}</h2>
                        <p className="catalog-idea">{catalogMode === "heroes" ? item.title : item.idea}</p>
                        <div className="catalog-card-footer">
                          <div className="catalog-meta">
                            {catalogMode === "games" && heroSprite && <img src={heroSprite} alt="" width={40} height={40}
                              loading="lazy" style={{ objectFit: "contain" }} />}
                            {catalogMode === "games" && <span>🐾 {item.heroName}</span>}
                            <span>@{item.authorNickname}</span>
                          </div>
                          <button
                            type="button"
                            className="round-play"
                            aria-label={`Запустить «${item.title}»`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void openCatalogGame(item);
                            }}
                          >
                            ▶
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </div>
        )}
      </main>

      <nav className="small-tabs" aria-label="Мобильное меню">{navigation}</nav>

      {filterDrawerOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setFilterDrawerOpen(false)}
        >
          <aside
            className="filter-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Фильтр по темам"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2>Темы игр</h2>
              <button
                type="button"
                onClick={() => setFilterDrawerOpen(false)}
                aria-label="Закрыть"
              >
                ✕
              </button>
            </div>
            <div className="drawer-themes">
              <button
                type="button"
                className={selectedTheme === null ? "active" : undefined}
                onClick={() => {
                  setSelectedTheme(null);
                  setFilterDrawerOpen(false);
                }}
              >
                Все темы
              </button>
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={selectedTheme === theme.id ? "active" : undefined}
                  onClick={() => {
                    setSelectedTheme(theme.id);
                    setFilterDrawerOpen(false);
                  }}
                >
                  {THEME_ICONS[theme.id] ?? "✦"} {theme.label}
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {nickModalOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => {
            pendingPublishAfterNick.current = false;
            setNickModalOpen(false);
          }}
        >
          <form
            className="nick-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Выбор игрового никнейма"
            onSubmit={submitNickname}
            onClick={(e) => e.stopPropagation()}
          >
            <h2>Как тебя звать?</h2>
            <p>Введи игровой никнейм. Телефон и почта не нужны.</p>
            <input
              type="text"
              value={nickInput}
              placeholder="Например, ЛётчикМакс"
              onChange={(e) => setNickInput(e.target.value)}
              autoFocus
            />
            {nickError && (
              <p className="error-text" role="alert">
                {nickError}
              </p>
            )}
            <div className="preview-buttons">
              <button type="submit" className="accept-btn">
                Сохранить никнейм
              </button>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => {
                  pendingPublishAfterNick.current = false;
                  setNickModalOpen(false);
                }}
              >
                Отмена
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
