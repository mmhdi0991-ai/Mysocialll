
import React, { useState, useEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { motion, AnimatePresence, useScroll, useTransform, useAnimation, PanInfo } from "framer-motion";
import { 
  Home, Search, PlusSquare, Plus, MessageCircle, User, Heart,
  Share2, MoreHorizontal, Camera, Sparkles, ImagePlus, Mic, Square,
  MapPin, Music2, Send, Zap, Bookmark, ChevronLeft, Phone, Video, X, Settings,
  Trash2, Bell, ArrowLeft, CheckCheck, LockKeyhole, UserPlus, UserCheck, Clock3, SlidersHorizontal, Volume2, VolumeX,
  BarChart3, BadgeCheck, Grid3X3, Clapperboard, UserSquare2, Pencil, Eye, Users,
} from "lucide-react";
import { GoogleGenAI } from "@google/genai";
import { SettingsDashboard } from "./SettingsDashboard";
import { AuthScreen } from "./AuthScreen";
import { supabase } from "./supabaseClient";
import type { Session } from "@supabase/supabase-js";

// Share one in-flight mutual-follow lookup across Home, Stories and the share picker.
// The short TTL avoids repeating the same two-direction relationship lookup on every screen.
const mutualFollowCache = new Map<string, { expiresAt: number; promise: Promise<string[]> }>();
const invalidateMutualFollowCache = (userId?: string) => {
  if (userId) mutualFollowCache.delete(userId);
  else mutualFollowCache.clear();
};
const getMutualFollowIds = (userId: string): Promise<string[]> => {
  const cached = mutualFollowCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;
  const promise = (async () => {
    const { data, error } = await supabase
      .from("follows")
      .select("follower_id,following_id")
      .eq("status", "accepted")
      .or(`follower_id.eq.${userId},following_id.eq.${userId}`);
    if (error) throw error;
    const outgoing = new Set((data || []).filter(row => row.follower_id === userId).map(row => row.following_id));
    const incoming = new Set((data || []).filter(row => row.following_id === userId).map(row => row.follower_id));
    return [...new Set([userId, ...[...outgoing].filter(id => incoming.has(id))])];
  })();
  mutualFollowCache.set(userId, { expiresAt: Date.now() + 15000, promise });
  void promise.catch(() => {
    if (mutualFollowCache.get(userId)?.promise === promise) mutualFollowCache.delete(userId);
  });
  return promise;
};

// --- Configuration & Constants ---
const APP_NAME = "My Social";
const API_KEY = process.env.API_KEY;

// --- Types ---
interface StoryViewerEntry {
  id: string;
  username: string;
  displayName: string;
  avatar?: string;
  seenAt?: string;
  relationship: "following" | "mutual" | "follow";
}

interface Story {
  id: number | string;
  user: string;
  img: string;
  avatar?: string;
  isUser?: boolean;
  userId?: string;
  videoKey?: string;
  videoUrl?: string;
  createdAt?: number;
  expiresAt?: string;
  viewers?: StoryViewerEntry[];
  isDemo?: boolean;
}

// Starter stories remain until the member follows ten real accounts.
const DEFAULT_DEMO_STORIES: Story[] = [
  { id: "demo-story-alex", user: "alex_designs", img: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=900&h=1500&fit=crop", avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=160&h=160&fit=crop", isDemo: true },
  { id: "demo-story-sarah", user: "sarah_travels", img: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=900&h=1500&fit=crop", avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=160&h=160&fit=crop", isDemo: true },
  { id: "demo-story-future", user: "future_tech", img: "https://images.unsplash.com/photo-1526045612212-70caf35c14df?w=900&h=1500&fit=crop", avatar: "https://images.unsplash.com/photo-1526045612212-70caf35c14df?w=160&h=160&fit=crop", isDemo: true },
  { id: "demo-story-music", user: "music_vibe", img: "https://images.unsplash.com/photo-1493225255756-d9584f8606e9?w=900&h=1500&fit=crop", avatar: "https://images.unsplash.com/photo-1493225255756-d9584f8606e9?w=160&h=160&fit=crop", isDemo: true },
  { id: "demo-story-jason", user: "jason_dev", img: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=900&h=1500&fit=crop", avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=160&h=160&fit=crop", isDemo: true },
];

interface Comment {
  id: number | string;
  user: string;
  text: string;
  avatar?: string;
}

interface Post {
  id: number | string;
  user: string;
  avatar: string;
  image: string;
  likes: number;
  caption: string;
  location?: string;
  liked: boolean;
  comments?: Comment[];
  isReel?: boolean;
  videoUrl?: string;
  videoKey?: string;
}

// Starter posts remain visible until the member follows ten real accounts.
const DEFAULT_DEMO_POSTS: Post[] = [
  {
    id: "demo-post-neon",
    user: "neon_dreamer",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=800&h=1000&fit=crop",
    likes: 1240,
    caption: "Lost in the datastream. 🌌 #cyberpunk #future",
    location: "Neo Tokyo",
    liked: false,
    isDemo: true,
  },
  {
    id: "demo-post-architecture",
    user: "minimal_arch",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1486325212027-8081e485255e?w=800&h=1000&fit=crop",
    likes: 856,
    caption: "Geometry is the language of the universe.",
    location: "Berlin, Germany",
    liked: false,
    isDemo: true,
  },
  {
    id: "demo-post-coffee",
    user: "coffee_vibes",
    avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1497935586351-b67a49e012bf?w=800&h=1000&fit=crop",
    likes: 2190,
    caption: "Morning starts with the perfect brew. ☕✨",
    location: "Seattle, WA",
    liked: false,
    isDemo: true,
  },
  {
    id: "demo-post-nature",
    user: "nature_lens",
    avatar: "https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=800&h=1000&fit=crop",
    likes: 4320,
    caption: "Breathe in the wild air. 🌲⛰️",
    location: "Swiss Alps",
    liked: false,
    isDemo: true,
  },
];

interface UserProfile {
  name: string;
  username: string;
  bio: string;
  website: string;
  avatar: string;
  stats: {
    posts: string;
    followers: string;
    following: string;
  };
}

interface SharedPostPreview { postId: string; creator: string; mediaUrl: string; mediaType: "image" | "video"; caption: string; }
interface Message {
  id: string;
  text: string;
  senderId: string; // 'me' or user handle
  timestamp: Date;
  mediaType?: "image" | "audio";
  mediaUrl?: string;
  isSharedPost?: boolean;
  sharedPost?: SharedPostPreview | null;
}

interface Conversation {
  id: string;
  status?: "pending" | "accepted" | "declined";
  requestedBy?: string;
  user: {
    name: string;
    username: string;
    avatar: string;
    isOnline: boolean;
  };
  messages: Message[];
  unreadCount: number;
  historyLoaded?: boolean;
}

// --- Mock Data ---
const INITIAL_PROFILE: UserProfile = {
  name: "",
  username: "",
  bio: "",
  website: "",
  avatar: "",
  stats: { posts: "0", followers: "0", following: "0" }
};

// --- Media storage (IndexedDB): large videos can't live in localStorage ---
const MEDIA_DB = "mysocial_media";
const MEDIA_STORE = "blobs";
const MAX_VIDEO_MB = 200;

const openMediaDB = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(MEDIA_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(MEDIA_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const saveMedia = async (key: string, blob: Blob): Promise<void> => {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, "readwrite");
    tx.objectStore(MEDIA_STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const loadMedia = async (key: string): Promise<Blob | null> => {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(MEDIA_STORE, "readonly").objectStore(MEDIA_STORE).get(key);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
};

const deleteMedia = async (key: string): Promise<void> => {
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE, "readwrite");
    tx.objectStore(MEDIA_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const useStoredVideoUrl = (key?: string, remoteUrl?: string) => {
  const [url, setUrl] = useState<string | undefined>(remoteUrl);
  useEffect(() => {
    if (!key) {
      setUrl(remoteUrl);
      return;
    }
    let objectUrl: string | undefined;
    let cancelled = false;
    loadMedia(key)
      .then((blob) => {
        if (blob && !cancelled) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch((e) => console.error("Failed to load video", e));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key, remoteUrl]);
  return url;
};

const StoredVideo: React.FC<{ videoKey?: string; videoUrl?: string; videoRef?: React.Ref<HTMLVideoElement> } & React.VideoHTMLAttributes<HTMLVideoElement>> = ({
  videoKey,
  videoUrl,
  videoRef,
  ...rest
}) => {
  const src = useStoredVideoUrl(videoKey, videoUrl);
  if (!src) return <div className={rest.className} />;
  return <video ref={videoRef} src={src} playsInline preload="metadata" {...rest} />;
};

let feedReelsSoundEnabled = false;

const FeedAutoPlayVideo: React.FC<{ videoKey?: string; videoUrl?: string; poster?: string; className?: string }> = ({ videoKey, videoUrl, poster, className }) => {
  // Mobile browsers block audible autoplay until the viewer explicitly enables sound.
  // Keep that choice for the rest of the current app session while scrolling the feed.
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(() => !feedReelsSoundEnabled);
  const setVideoRef = useCallback((node: HTMLVideoElement | null) => setVideoElement(node), []);

  useEffect(() => {
    const video = videoElement;
    if (!video) return;
    video.muted = muted;
    video.defaultMuted = muted;
    video.playsInline = true;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
        void video.play().catch(() => {
          // If audible autoplay is blocked, fall back to muted playback.
          if (!video.muted) {
            video.muted = true;
            feedReelsSoundEnabled = false;
            setMuted(true);
            void video.play().catch(() => {});
          }
        });
      } else {
        video.pause();
      }
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });

    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [videoElement, muted]);

  const toggleSound = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const video = videoElement;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    feedReelsSoundEnabled = !nextMuted;
    setMuted(nextMuted);
    if (!nextMuted) void video.play().catch(() => {
      feedReelsSoundEnabled = false;
      setMuted(true);
    });
  };

  return (
    <div className="relative h-full w-full">
      <StoredVideo videoRef={setVideoRef} videoKey={videoKey} videoUrl={videoUrl} poster={poster} className={className} muted={muted} loop playsInline preload="metadata" />
      <button
        type="button"
        onClick={toggleSound}
        aria-label={muted ? "Turn reel sound on" : "Mute reel sound"}
        className="absolute bottom-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/55 text-lg text-white shadow-lg backdrop-blur-md"
      >
        {muted ? "🔇" : "🔊"}
      </button>
    </div>
  );
};

const drawToJpeg = (source: CanvasImageSource, w: number, h: number, maxSide: number, quality = 0.82): string => {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
};

const readImageAsJpeg = (file: Blob, maxSide = 1080): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        resolve(drawToJpeg(img, img.naturalWidth, img.naturalHeight, maxSide));
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image"));
    };
    img.src = url;
  });

const readVideoPoster = (file: Blob): Promise<{ poster: string; duration: number }> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = url;
    const finish = (fn: () => void) => {
      URL.revokeObjectURL(url);
      fn();
    };
    video.onloadeddata = () => {
      video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    };
    video.onseeked = () => {
      try {
        const poster = drawToJpeg(video, video.videoWidth, video.videoHeight, 720);
        finish(() => resolve({ poster, duration: video.duration || 0 }));
      } catch (e) {
        finish(() => reject(e));
      }
    };
    video.onerror = () => finish(() => reject(new Error("video")));
  });



const INITIAL_POSTS: Post[] = [
  {
    id: 101,
    user: "neon_dreamer",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=800&h=1000&fit=crop",
    likes: 1240,
    caption: "Lost in the datastream. 🌌 #cyberpunk #future",
    location: "Neo Tokyo",
    liked: false,
  },
  {
    id: 102,
    user: "minimal_arch",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1486325212027-8081e485255e?w=800&h=1000&fit=crop",
    likes: 856,
    caption: "Geometry is the language of the universe.",
    location: "Berlin, Germany",
    liked: true,
  },
  {
    id: 103,
    user: "coffee_vibes",
    avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1497935586351-b67a49e012bf?w=800&h=1000&fit=crop",
    likes: 2190,
    caption: "Morning starts with the perfect brew. ☕✨",
    location: "Seattle, WA",
    liked: true,
  },
  {
    id: 104,
    user: "nature_lens",
    avatar: "https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=100&h=100&fit=crop",
    image: "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=800&h=1000&fit=crop",
    likes: 4320,
    caption: "Breathe in the wild air. 🌲⛰️",
    location: "Swiss Alps",
    liked: false,
  }
];



// --- Components ---

// Story Viewer Component
interface StoryViewerProps {
  stories: Story[];
  startIndex: number;
  onClose: () => void;
  onDelete?: (id: number | string) => void;
  onReply?: (username: string, text: string) => void;
  onViewStory?: (story: Story) => void;
  likedStoryIds: string[];
  onToggleStoryLike: (storyId: string) => void;
}

const StoryViewer: React.FC<StoryViewerProps> = ({ stories, startIndex, onClose, onDelete, onReply, onViewStory, likedStoryIds, onToggleStoryLike }) => {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const [progress, setProgress] = useState(0);
  const controls = useAnimation();
  const baseDuration = 5000; // 5 seconds per photo story
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replySent, setReplySent] = useState(false);
  const [paused, setPaused] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [showViewers, setShowViewers] = useState(false);
  const [viewerSearch, setViewerSearch] = useState("");
  const [viewerFilter, setViewerFilter] = useState<"all" | "following" | "mutual">("all");
  const storyVideoRef = useRef<HTMLVideoElement>(null);
  const activeStory = stories[currentIndex];
  const isVideoStory = Boolean(activeStory?.videoUrl || activeStory?.videoKey);
  const storyDuration = isVideoStory ? Math.max(1000, videoDuration ?? 15000) : baseDuration;

  useEffect(() => {
    setVideoDuration(null);
    setReplyText("");
    setReplySent(false);
    setShowViewers(false);
    setViewerSearch("");
    setViewerFilter("all");
    setVideoMuted(true);
    setProgress(0);
  }, [currentIndex]);

  useEffect(() => {
    const video = storyVideoRef.current;
    if (!video) return;
    video.muted = videoMuted;
    if (paused) video.pause();
    else void video.play().catch(() => setPaused(true));
  }, [paused, videoMuted, currentIndex, activeStory?.videoUrl, activeStory?.videoKey]);

  useEffect(() => {
    if (!activeStory) return;
    onViewStory?.(activeStory);
  }, [activeStory?.id, onViewStory]);

  useEffect(() => {
    if (paused) return;
    const intervalTime = 100;
    const step = 100 / (storyDuration / intervalTime);
    const timer = window.setInterval(() => {
      setProgress((previous) => Math.min(100, previous + step));
    }, intervalTime);
    return () => window.clearInterval(timer);
  }, [currentIndex, storyDuration, paused]);

  useEffect(() => {
    if (progress < 100) return;
    if (currentIndex < stories.length - 1) setCurrentIndex((index) => index + 1);
    else onClose();
  }, [progress, currentIndex, stories.length, onClose]);

  const handleTap = (e: React.MouseEvent) => {
    const width = window.innerWidth;
    const x = e.clientX;
    
    // Reset timer on manual navigation by setting progress to 0 implicitly via index change
    if (x < width * 0.3) {
      // Previous
      if (currentIndex > 0) {
        setCurrentIndex(currentIndex - 1);
      }
    } else {
      // Next
      if (currentIndex < stories.length - 1) {
        setCurrentIndex(currentIndex + 1);
      } else {
        onClose();
      }
    }
  };

  const handleDragEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 100) {
      onClose();
    } else {
      controls.start({ y: 0 });
    }
  };

  useEffect(() => {
    if (stories.length === 0) {
      onClose();
    } else if (currentIndex >= stories.length) {
      setCurrentIndex(stories.length - 1);
    }
  }, [stories.length, currentIndex, onClose]);

  const currentStory = stories[currentIndex];
  if (!currentStory) return null;

  const storyAgeLabel = currentStory.createdAt
    ? (() => {
        const minutes = Math.max(0, Math.floor((Date.now() - currentStory.createdAt!) / 60000));
        return minutes < 1 ? "Just now" : minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
      })()
    : "Recently";

  const sendReply = () => {
    const text = replyText.trim();
    if (!text || !onReply) return;
    onReply(currentStory.user, text);
    setReplyText("");
    setReplySent(true);
    setTimeout(() => setReplySent(false), 1500);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      className="fixed inset-0 z-50 bg-black flex flex-col"
    >
      <motion.div
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.7}
        onDragEnd={handleDragEnd}
        animate={controls}
        className="w-full h-full relative"
      >
        {/* Background Blur */}
        <div className="absolute inset-0 z-0">
             <img src={currentStory.img} className="w-full h-full object-cover blur-3xl opacity-50" />
             <div className="absolute inset-0 bg-black/30" />
        </div>

        {/* Main Content */}
        <div className="absolute inset-0 z-10 flex flex-col">
            {/* Progress Bars */}
            <div className="flex space-x-1 p-3 pt-4 z-20">
            {stories.map((story, index) => (
                <div key={story.id} className="h-1 flex-1 bg-white/30 rounded-full overflow-hidden">
                <motion.div 
                    className="h-full bg-white"
                    initial={{ width: index < currentIndex ? "100%" : "0%" }}
                    animate={{ width: index < currentIndex ? "100%" : index === currentIndex ? `${progress}%` : "0%" }}
                    transition={{ ease: "linear", duration: index === currentIndex ? 0.05 : 0.3 }}
                />
                </div>
            ))}
            </div>

            {/* Header */}
            <div className="px-4 py-2 flex items-center justify-between z-20">
                <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full border border-white/50 overflow-hidden">
                        <img src={currentStory.avatar || currentStory.img} className="w-full h-full object-cover" />
                    </div>
                    <div>
                        <p className="text-white font-bold text-sm shadow-black drop-shadow-md">{currentStory.user}</p>
                        <p className="text-white/70 text-xs drop-shadow-md">{currentStory.isDemo ? "حساب نمونه" : storyAgeLabel}</p>
                        <p className="text-white/70 text-xs drop-shadow-md">{storyAgeLabel}</p>
                    </div>
                </div>
                <div className="flex items-center space-x-4">
                    {isVideoStory && (
                      <button type="button" aria-label={videoMuted ? "Unmute story" : "Mute story"} onClick={() => setVideoMuted((muted) => !muted)}>
                        {videoMuted ? <VolumeX className="w-5 h-5 text-white drop-shadow-md" /> : <Volume2 className="w-5 h-5 text-white drop-shadow-md" />}
                      </button>
                    )}
                    {currentStory.isUser && onDelete && (
                        <button
                            type="button"
                            aria-label="Delete story"
                            onClick={() => {
                                if (window.confirm("Delete this story?")) onDelete(currentStory.id);
                            }}
                        >
                            <Trash2 className="text-white w-6 h-6 drop-shadow-md" strokeWidth={1.5} />
                        </button>
                    )}
                    <button onClick={onClose}>
                        <span className="text-2xl leading-none" aria-hidden="true">✕</span>
                    </button>
                </div>
            </div>

            {/* Story Image */}
            <div
              className="flex-1 flex items-center justify-center relative overflow-hidden my-2 rounded-xl mx-2 select-none"
              onClick={handleTap}
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerCancel={() => setPaused(false)}
              onPointerLeave={() => setPaused(false)}
            >
                <AnimatePresence mode="wait">
                    {currentStory.videoUrl || currentStory.videoKey ? (
                        <StoredVideo
                            key={currentStory.id}
                            videoRef={storyVideoRef}
                            videoKey={currentStory.videoKey}
                            videoUrl={currentStory.videoUrl}
                            poster={currentStory.img}
                            autoPlay
                            muted={videoMuted}
                            onEnded={() => setProgress(100)}
                            onLoadedMetadata={(e) => setVideoDuration(Number.isFinite(e.currentTarget.duration) ? Math.round(e.currentTarget.duration * 1000) : null)}
                            className="max-h-full max-w-full rounded-xl object-contain"
                        />
                    ) : (
                        <motion.img
                            key={currentStory.id}
                            src={currentStory.img}
                            initial={{ opacity: 0, x: 50 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -50 }}
                            transition={{ duration: 0.2 }}
                            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
                            alt="Story"
                        />
                    )}
                </AnimatePresence>
            </div>

            {currentStory.isDemo && <div className="px-4 pb-2 text-center text-[11px] text-white/55">این استوری نمایشی است</div>}
            {currentStory.isUser && (
              <div className="absolute inset-x-0 bottom-0 z-30">
                <AnimatePresence>
                  {showViewers && (
                    <motion.div
                      initial={{ y: 36, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 36, opacity: 0 }}
                      transition={{ type: "spring", stiffness: 340, damping: 32 }}
                      className="mx-auto flex max-h-[76vh] w-full flex-col overflow-hidden rounded-t-[30px] border border-[#d6ad62]/45 bg-[linear-gradient(155deg,rgba(20,18,15,.98),rgba(4,4,4,.99)_48%)] shadow-[0_-12px_55px_rgba(0,0,0,.62),0_-2px_24px_rgba(212,169,91,.12)]"
                    >
                      <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-gradient-to-r from-[#9b7337] via-[#f4d18b] to-[#9b7337]" />
                      <div className="flex items-center justify-between px-5 pb-3 pt-4">
                        <div className="flex items-center gap-3">
                          <Eye className="h-6 w-6 text-[#e8c27e]" />
                          <div>
                            <p className="text-[19px] font-semibold tracking-tight text-white">{(currentStory.viewers ?? []).length} viewers</p>
                            <p className="text-[10px] tracking-[.2em] text-white/40">STORY AUDIENCE</p>
                          </div>
                        </div>
                        <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#d6ad62]/20 bg-[#d6ad62]/10 text-[#e8c27e]">
                          <BarChart3 className="h-5 w-5" />
                        </div>
                      </div>
                      <div className="px-4 pb-3">
                        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.055] px-3.5 py-3 focus-within:border-[#d6ad62]/50">
                          <Search className="h-4 w-4 shrink-0 text-white/45" />
                          <input value={viewerSearch} onChange={(e) => setViewerSearch(e.target.value)} placeholder="Search viewers..." className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/35" />
                          {viewerSearch && <button type="button" onClick={() => setViewerSearch("")} aria-label="Clear search" className="text-white/45"><X className="h-4 w-4" /></button>}
                        </div>
                      </div>
                      <div className="flex gap-2 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
                        {([
                          ["all", "All", (currentStory.viewers ?? []).length],
                          ["following", "Following", (currentStory.viewers ?? []).filter(v => v.relationship === "following" || v.relationship === "mutual").length],
                          ["mutual", "Mutual", (currentStory.viewers ?? []).filter(v => v.relationship === "mutual").length],
                        ] as const).map(([key, label, count]) => (
                          <button key={key} type="button" onClick={() => setViewerFilter(key)} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-medium transition-all ${viewerFilter === key ? "border-[#e8c27e] bg-[#d6ad62]/15 text-[#f3d18e] shadow-[0_0_18px_rgba(214,173,98,.14)]" : "border-white/10 bg-white/[0.035] text-white/65"}`}>
                            {label} <span className="ml-1 tabular-nums opacity-75">{count}</span>
                          </button>
                        ))}
                        <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-3 text-[11px] text-white/45"><Clock3 className="h-3.5 w-3.5" /> Recent</span>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2">
                        {(() => {
                          const allViewers = currentStory.viewers ?? [];
                          const normalizedSearch = viewerSearch.trim().toLowerCase().replace(/^@/, "");
                          const visibleViewers = allViewers
                            .filter(viewer => viewerFilter === "all" || (viewerFilter === "following" ? viewer.relationship !== "follow" : viewer.relationship === "mutual"))
                            .filter(viewer => !normalizedSearch || viewer.username.toLowerCase().includes(normalizedSearch) || viewer.displayName.toLowerCase().includes(normalizedSearch))
                            .sort((a, b) => new Date(b.seenAt || 0).getTime() - new Date(a.seenAt || 0).getTime());
                          if (!visibleViewers.length) return <div className="py-12 text-center text-sm text-white/45">{allViewers.length ? "No viewers match this filter." : "No views yet."}</div>;
                          return visibleViewers.map((viewer) => {
                            const seenMs = viewer.seenAt ? Math.max(0, Date.now() - new Date(viewer.seenAt).getTime()) : 0;
                            const seenLabel = !viewer.seenAt ? "Recently" : seenMs < 60000 ? "Just now" : seenMs < 3600000 ? `${Math.floor(seenMs / 60000)}m ago` : seenMs < 86400000 ? `${Math.floor(seenMs / 3600000)}h ago` : `${Math.floor(seenMs / 86400000)}d ago`;
                            return (
                              <div key={viewer.id} className="flex items-center gap-3 border-b border-white/[0.055] py-3 last:border-0">
                                <div className="relative h-12 w-12 shrink-0 rounded-full bg-gradient-to-br from-[#f5d48e] via-[#b7833e] to-[#e45b9d] p-[2px]">
                                  <div className="h-full w-full overflow-hidden rounded-full bg-[#171513] p-[1px]">
                                    {viewer.avatar ? <img src={viewer.avatar} alt="" className="h-full w-full rounded-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-[#e8c27e]">{viewer.displayName.slice(0,1).toUpperCase()}</div>}
                                  </div>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-[13px] font-semibold text-white">{viewer.displayName}</p>
                                  <p className="truncate text-[11px] text-white/45">@{viewer.username}</p>
                                </div>
                                <div className="hidden shrink-0 items-center gap-1 text-[10px] text-white/45 sm:flex"><Clock3 className="h-3 w-3" />{seenLabel}</div>
                                <span className={`shrink-0 rounded-full border px-2.5 py-1.5 text-[10px] font-medium ${viewer.relationship === "follow" ? "border-white/10 bg-white/[0.04] text-white/75" : "border-[#d6ad62]/25 bg-[#d6ad62]/10 text-[#e8c27e]"}`}>
                                  {viewer.relationship === "mutual" ? <><Users className="mr-1 inline h-3 w-3" />Mutual</> : viewer.relationship === "following" ? <><UserCheck className="mr-1 inline h-3 w-3" />Following</> : <><UserPlus className="mr-1 inline h-3 w-3" />Follow</>}
                                </span>
                              </div>
                            );
                          });
                        })()}
                      </div>
                      <div className="border-t border-[#d6ad62]/20 bg-black/40 px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Users className="h-6 w-6 text-[#e8c27e]" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-white"><span className="text-[#f0ca82]">{(currentStory.viewers ?? []).length}</span> people viewed your story</p>
                            <p className="text-[10px] text-white/40">Your story audience · My Social</p>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  onClick={() => { setShowViewers((v) => !v); setPaused((p) => !showViewers ? true : false); }}
                  className={`mx-4 mb-5 flex w-[calc(100%-2rem)] items-center justify-between rounded-2xl border px-4 py-3 text-left shadow-lg backdrop-blur-xl transition-all ${showViewers ? "border-[#e8c27e]/50 bg-black/70 text-[#f0ca82]" : "border-white/15 bg-black/45 text-white/85"}`}
                >
                  <span className="flex items-center gap-2 text-xs font-semibold tracking-wide"><Eye className="h-4 w-4 text-[#e8c27e]" /> Seen by {(currentStory.viewers ?? []).length}</span>
                  <span className="text-[10px] uppercase tracking-[.18em]">{showViewers ? "Close" : "View viewers"}</span>
                </button>
              </div>
            )}

            {/* Footer Input */}
            <div className="p-4 pb-8 z-20">
                <div className={`flex items-center space-x-3 ${currentStory.isUser || currentStory.isDemo ? 'hidden' : ''}`}>
                    <div className="flex-1 h-12 rounded-full border border-white/30 flex items-center px-4 bg-black/20 backdrop-blur-sm">
                        <input
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            onFocus={() => setPaused(true)}
                            onBlur={() => setPaused(false)}
                            onKeyDown={(e) => { if (e.key === "Enter") sendReply(); }}
                            placeholder={replySent ? "Sent" : `Reply to ${currentStory.user}...`}
                            className="bg-transparent w-full text-white placeholder-white/70 focus:outline-none text-sm"
                        />
                    </div>
                    <button
                        type="button"
                        aria-label="Like story"
                        onClick={() => { if (typeof currentStory.id === "string") onToggleStoryLike(currentStory.id); }}
                        className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors"
                    >
                        <Heart className={`w-7 h-7 ${likedStoryIds.includes(String(currentStory.id)) ? "text-gold fill-gold" : "text-white"}`} strokeWidth={1.25} />
                    </button>
                    <button
                        type="button"
                        aria-label="Send reply"
                        onClick={sendReply}
                        disabled={!replyText.trim()}
                        className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-white/10 transition-colors disabled:opacity-40"
                    >
                        <span className="text-2xl leading-none" aria-hidden="true">📤</span>
                    </button>
                </div>
            </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

// 1. Stories Rail with 3D effect
interface StoriesRailProps {
  stories: Story[];
  onAddStory: (img: string, videoFile?: File) => Promise<void>;
  onStoryClick: (index: number) => void;
}

const StoriesRail: React.FC<StoriesRailProps> = ({ stories, onAddStory, onStoryClick }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const storyEntries = stories.reduce<Array<{ story: Story; index: number }>>((entries, story, index) => {
    const ownerKey = story.userId || story.user;
    if (!entries.some((entry) => (entry.story.userId || entry.story.user) === ownerKey)) entries.push({ story, index });
    return entries;
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      if (file.type.startsWith("video/")) {
        if (!["video/mp4", "video/webm"].includes(file.type)) {
          alert("Please choose an MP4 or WebM video for your story.");
          return;
        }
        if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
          alert(`This video is too large. The limit is ${MAX_VIDEO_MB} MB.`);
          return;
        }
        const { poster, duration } = await readVideoPoster(file);
        if (!duration || duration > 60000) {
          alert("Story videos must be 60 seconds or shorter.");
          return;
        }
        await onAddStory(poster, file);
      } else {
        await onAddStory(await readImageAsJpeg(file));
      }
    } catch (err) {
      console.error(err);
      alert("This file can't be opened. Try another one.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="stories-rail flex items-start gap-4 overflow-x-auto px-4 py-3 scrollbar-none">
      {/* My Story Add Button */}
      <div 
        className="relative flex w-[58px] flex-shrink-0 cursor-pointer flex-col items-center gap-1.5"
        onClick={() => { if (!isUploading) fileInputRef.current?.click(); }}
      >
        <div className="relative h-[58px] w-[58px] rounded-full border border-dashed border-gray-400/60 bg-white/[0.03] p-[3px] transition-colors group-hover:border-gold/70">
          <div className="flex h-full w-full items-center justify-center rounded-full bg-black/40">
            <span className="text-xl leading-none text-zinc-300" aria-hidden="true">+</span>
          </div>
        </div>
        <span className="max-w-[66px] truncate text-[10px] font-medium tracking-normal text-zinc-400">{isUploading ? "Uploading…" : "Your story"}</span>
        <input 
          type="file" 
          ref={fileInputRef} 
          accept="image/*,video/*" 
          className="hidden" 
          onChange={handleFileChange}
        />
      </div>

      {storyEntries.map(({ story, index }) => (
        <motion.div 
            key={story.id} 
            className="flex w-[58px] flex-shrink-0 cursor-pointer flex-col items-center gap-1.5"
            whileTap={{ scale: 0.95 }}
            onClick={() => onStoryClick(index)}
        >
          <div className={`h-[58px] w-[58px] rounded-full p-[2px] ${story.isUser ? "bg-zinc-600/50" : "bg-gold"}`}>
            <img src={story.img} alt={story.user} className="h-full w-full rounded-full border-2 border-[#090909] object-cover" loading="lazy" />
          </div>
          <span className="max-w-[66px] truncate text-[10px] font-medium tracking-normal text-zinc-400">{story.user}</span>
        </motion.div>
      ))}
    </div>
  );
};

interface PostCardProps {
  post: Post;
  isSaved: boolean;
  onToggleSave: () => void;
  isOwn: boolean;
  isFollowing: boolean;
  onToggleFollow: () => void;
  onDelete: (id: number | string) => void;
  onOpenUser: (username: string) => void;
  onLike: (username: string, postId: number | string, liked: boolean) => void;
  onSharePost: (post: Post) => void;
}
const PostCard: React.FC<PostCardProps> = ({ post, isSaved, onToggleSave, isOwn, isFollowing, onToggleFollow, onDelete, onOpenUser, onLike, onSharePost }) => {
  const [isLiked, setIsLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likes);
  const [showHeart, setShowHeart] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>(post.comments || []);
  const [newComment, setNewComment] = useState("");

  const handleDoubleTap = () => {
    if (!isLiked) {
      setIsLiked(true);
      setLikes(l => l + 1);
      if (!isOwn && !post.isDemo) onLike(post.user, post.id, true);
    }
    setShowHeart(true);
    setTimeout(() => setShowHeart(false), 800);
  };

  const toggleLike = () => {
    if (isLiked) {
      setLikes(l => l - 1);
    } else {
      setLikes(l => l + 1);
    }
    setIsLiked(!isLiked);
    if (!isOwn && !post.isDemo) onLike(post.user, post.id, !isLiked);
  };

  const submitComment = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!newComment.trim()) return;
    const comment: Comment = {
      id: Date.now(),
      user: "alex_designs", // Mocked current user
      text: newComment.trim(),
    };
    setComments(prev => [...prev, comment]);
    setNewComment("");
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 50 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, ease: "easeOut" }}
      className="post-card mb-6 relative bg-gradient-to-b from-[#11100e] to-[#090909] border border-white/[0.075] rounded-[26px] mx-3 overflow-hidden shadow-[0_14px_38px_rgba(0,0,0,.22)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 top-0 z-10">
        <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-gold/70 p-[1px]">
                <img src={post.avatar} className="w-full h-full rounded-full border border-black/50 object-cover" />
            </div>
            <div>
                <button type="button" onClick={() => onOpenUser(post.user)} className="post-username text-[15px] font-bold text-white tracking-tight leading-tight text-left hover:underline underline-offset-4">{post.user}</button>
                {post.location && <p className="text-xs text-gray-400 flex items-center font-medium mt-0.5"><span className="mr-1 text-xs leading-none" aria-hidden="true">📍</span>{post.location}</p>}
            </div>
        </div>
        <div className="flex items-center gap-3">
          {!isOwn && !post.isDemo && (
            <button
              type="button"
              onClick={onToggleFollow}
              className={`text-[10px] uppercase tracking-[0.16em] px-3 h-7 rounded-full border transition ${
                isFollowing ? "border-white/15 text-zinc-400" : "border-gold/60 text-gold"
              }`}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          )}
          {isOwn && (
            <button
              type="button"
              aria-label="Delete post"
              onClick={() => {
                if (window.confirm("Delete this post?")) onDelete(post.id);
              }}
              className="text-zinc-500 hover:text-red-400 transition"
            >
              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Image Container */}
      <div 
        className="relative mx-2 mb-2 w-[calc(100%-16px)] aspect-[4/5] rounded-[19px] bg-black overflow-hidden cursor-pointer shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]"
        onDoubleClick={handleDoubleTap}
      >
        {(post.videoUrl || post.videoKey) ? (
          <FeedAutoPlayVideo videoKey={post.videoKey} videoUrl={post.videoUrl} poster={post.image} className="w-full h-full object-cover" />
        ) : (
          <img src={post.image} className="w-full h-full object-cover" loading="lazy" />
        )}
        
        {/* Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20 opacity-0 hover:opacity-100 transition-opacity duration-500 pointer-events-none">
        </div>

        {/* Double Tap Heart Animation */}
        <AnimatePresence>
          {showHeart && (
            <motion.div 
              initial={{ scale: 0, opacity: 0, rotate: -15 }}
              animate={{ scale: 1.2, opacity: 1, rotate: 0 }}
              exit={{ scale: 0, opacity: 0, rotate: 15 }}
              transition={{ type: "spring", stiffness: 300, damping: 15 }}
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
            >
              <Heart className="w-28 h-28 text-gold fill-gold drop-shadow-lg" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Actions */}
      <div className="px-5 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-6">
            <motion.button whileTap={{ scale: 0.8 }} onClick={toggleLike} className="group">
                <Heart className={`post-like-icon w-7 h-7 cursor-pointer transition-all duration-300 ease-out group-hover:scale-110 ${isLiked ? "text-gold fill-gold" : "text-white hover:text-gold"}`} strokeWidth={1.25} />
            </motion.button>
            <button type="button" aria-label="Comments" onClick={() => setShowComments(!showComments)} className="group flex h-9 w-9 items-center justify-center text-white/90 transition active:scale-90">
              <MessageCircle className="h-[22px] w-[22px]" strokeWidth={1.65} />
            </button>
            <button type="button" aria-label="Share in direct message" onClick={() => onSharePost(post)} className="group flex h-9 w-9 items-center justify-center text-white/90 transition active:scale-90">
              <Send className="h-[20px] w-[20px]" strokeWidth={1.65} />
            </button>
        </div>
        <button onClick={onToggleSave} className="group">
            <span className={`text-[24px] leading-none transition-transform duration-200 group-hover:scale-110 ${isSaved ? "scale-110" : "grayscale brightness-0 invert"}`} aria-hidden="true">🔖</span>
        </button>
      </div>

      {/* Caption & Comments */}
      <div className="px-5 pb-5">
        <p className="post-likes-count font-bold text-[15px] mb-2 text-white">{likes.toLocaleString()} likes</p>
        <p className="text-[14.5px] text-gray-200 leading-relaxed font-light">
            <span className="post-username font-bold mr-2 text-white">{post.user}</span>
            {post.caption}
        </p>
        <button 
          onClick={() => setShowComments(!showComments)}
          className="text-gray-500 text-xs mt-3 uppercase tracking-widest cursor-pointer hover:text-gray-300 transition-colors font-medium"
        >
          {comments.length > 0 ? `View all ${comments.length} comments` : "Add a comment..."}
        </button>

        {/* Comments Section */}
        <AnimatePresence>
          {showComments && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 space-y-3 overflow-hidden"
            >
              <div className="max-h-40 overflow-y-auto pr-2 scrollbar-none space-y-3">
                {comments.map(c => (
                  <div key={c.id} className="text-[14px]">
                    <span className="post-username font-bold mr-2 text-white">{c.user}</span>
                    <span className="text-gray-300 font-light">{c.text}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={submitComment} className="flex items-center gap-3 mt-3 pt-3 border-t border-white/10">
                <input 
                  type="text" 
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Leave a thought..." 
                  className="flex-1 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-white/30 transition-colors"
                />
                <button 
                  type="submit" 
                  disabled={!newComment.trim()}
                  className="text-gold font-medium text-sm disabled:opacity-50 cursor-pointer disabled:cursor-default"
                >
                  Post
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
};

// 3. Create Modal with Gemini AI
interface CreateModalProps {
    isOpen: boolean;
    onClose: () => void;
    onShare: (image: string, caption: string, videoUrl?: string, videoFile?: File) => void;
}
const CreateModal: React.FC<CreateModalProps> = ({ isOpen, onClose, onShare }) => {
  const [caption, setCaption] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [generatedCaption, setGeneratedCaption] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.type.startsWith("video/")) {
        if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
          alert(`This video is too large. The limit is ${MAX_VIDEO_MB} MB.`);
          return;
        }
        const { poster } = await readVideoPoster(file);
        setSelectedVideo(file);
        setSelectedImage(poster);
      } else {
        setSelectedVideo(null);
        setSelectedImage(await readImageAsJpeg(file));
      }
    } catch (err) {
      console.error(err);
      alert("This file can't be opened. Try another one.");
    }
  };

  const handleShare = (e?: React.MouseEvent | React.FormEvent) => {
    if (e) e.preventDefault();
    console.log("Share button triggered", selectedImage, caption);

    if (selectedImage) {
       onShare(selectedImage, caption || "", videoUrl, selectedVideo ?? undefined);
       setVideoUrl("");
       setSelectedVideo(null);
       setCaption("");
       setSelectedImage(null);
       setGeneratedCaption("");
       onClose();
    }
  };

  const generateCaption = async () => {
    if (!caption) return;
    setLoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey: API_KEY });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Write a short, viral, witty social media caption for a post about: "${caption}". Include 3 relevant trending hashtags. Return only the caption.`,
      });
      setGeneratedCaption(response.text.trim());
    } catch (error) {
      console.error(error);
      setGeneratedCaption("Error generating caption. Try again!");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: "100%" }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: "100%" }}
          transition={{ type: "spring", damping: 27, stiffness: 280 }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#050505] text-white"
        >
          <header className="relative z-10 flex h-[72px] shrink-0 items-center justify-between border-b border-white/[0.07] bg-black/80 px-5 backdrop-blur-xl">
            <button onClick={onClose} className="text-sm font-medium text-white/65 transition hover:text-white">Cancel</button>
            <div className="text-center">
              <h2 className="text-[17px] font-semibold tracking-tight">New Post</h2>
              <div className="mx-auto mt-1.5 h-[2px] w-10 rounded-full bg-gradient-to-r from-[#9d7837] via-[#f2d38c] to-[#9d7837]" />
            </div>
            <button onClick={handleShare} disabled={!selectedImage} className="rounded-full bg-gradient-to-r from-[#c9a65f] to-[#f0d28d] px-4 py-2 text-xs font-bold text-[#17120a] shadow-[0_4px_22px_rgba(218,184,111,.18)] transition hover:brightness-110 disabled:bg-white/10 disabled:text-white/25 disabled:shadow-none">Share</button>
          </header>

          <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 pt-4 sm:px-6">
            <div className="mx-auto w-full max-w-xl">
              <div className="relative mb-5 overflow-hidden rounded-[27px] border border-[#d6b66f]/35 bg-[#111] shadow-[0_12px_55px_rgba(0,0,0,.45),0_0_26px_rgba(205,166,91,.07)]">
                <div className="relative flex aspect-[4/4.15] w-full items-center justify-center">
                  {selectedImage ? (
                    <>
                      <img src={selectedImage} className="h-full w-full object-cover" alt="Selected media preview" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />
                      <button type="button" onClick={() => fileInputRef.current?.click()} className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-xl" aria-label="Change media"><Camera size={17} /></button>
                      <button type="button" onClick={() => { setSelectedImage(null); setSelectedVideo(null); }} className="absolute left-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/55 text-white backdrop-blur-xl" aria-label="Remove media"><X size={17} /></button>
                      {selectedVideo && <span className="absolute right-3 bottom-3 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-[10px] font-semibold tracking-wider text-white backdrop-blur-xl">VIDEO</span>}
                      <span className="absolute bottom-3 left-3 rounded-full border border-white/10 bg-black/55 px-3 py-1.5 text-[10px] text-white/90 backdrop-blur-xl">{selectedVideo ? "Video preview" : "Photo preview"}</span>
                    </>
                  ) : (
                    <button type="button" onClick={() => fileInputRef.current?.click()} className="group flex h-full w-full flex-col items-center justify-center px-6 text-center transition hover:bg-white/[0.025]">
                      <div className="mb-4 flex h-[66px] w-[66px] items-center justify-center rounded-[21px] border border-[#d7bd83]/25 bg-[#d7bd83]/[0.09] text-[#e2c98e] shadow-[0_0_40px_rgba(215,189,131,.08)] transition group-hover:scale-105"><ImagePlus size={28} strokeWidth={1.5} /></div>
                      <span className="text-[15px] font-semibold">Add photos or videos</span>
                      <span className="mt-2 text-xs text-white/40">Choose a moment from your gallery</span>
                      <span className="mt-5 rounded-full border border-[#d7bd83]/40 px-4 py-2 text-[10px] font-semibold text-[#e2c98e]">Browse gallery</span>
                    </button>
                  )}
                  <input type="file" accept="image/*,video/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
                </div>
              </div>

              <section className="rounded-[24px] border border-[#d0ad68]/35 bg-gradient-to-br from-[#171511] via-[#101010] to-[#0c0c0c] p-4 shadow-[0_12px_38px_rgba(0,0,0,.25)]">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#d7bd83]/20 bg-[#d7bd83]/10 text-[#e2c98e]"><Sparkles size={18} /></span>
                    <div><h3 className="text-sm font-semibold text-[#ead7aa]">Caption & AI Magic</h3><p className="mt-0.5 text-[10px] text-white/35">Make every post sound like you</p></div>
                  </div>
                  <span className="text-[10px] tabular-nums text-white/35">{caption.length}/2200</span>
                </div>
                <textarea
                  value={caption}
                  maxLength={2200}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a caption or describe your photo for AI..."
                  className="min-h-[116px] w-full resize-y rounded-[17px] border border-white/[0.06] bg-black/45 px-4 py-3.5 text-[14px] leading-6 text-white outline-none placeholder:text-white/30 focus:border-[#d7bd83]/45"
                />
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-[10px] text-white/35">AI can help shape your idea into a caption.</span>
                  <button onClick={generateCaption} disabled={loading || !caption.trim()} className="flex shrink-0 items-center gap-2 rounded-full border border-[#d7bd83]/45 bg-[#d7bd83]/10 px-4 py-2.5 text-[11px] font-semibold text-[#ead7aa] transition hover:bg-[#d7bd83]/20 disabled:opacity-35">
                    {loading ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[#ead7aa]/30 border-t-[#ead7aa]" /> : <Sparkles size={14} />}
                    {loading ? "Creating…" : "Write with AI"}
                  </button>
                </div>
                {generatedCaption && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-[17px] border border-[#d7bd83]/20 bg-[#d7bd83]/[0.06] p-3.5">
                    <p className="whitespace-pre-wrap text-[13px] leading-6 text-white/85">{generatedCaption}</p>
                    <button className="mt-3 rounded-full border border-[#d7bd83]/35 px-3.5 py-2 text-[10px] font-bold text-[#e2c98e]" onClick={() => { setCaption(generatedCaption); setGeneratedCaption(""); }}>Use this caption</button>
                  </motion.div>
                )}
              </section>

              <details className="group mt-4 overflow-hidden rounded-[21px] border border-white/[0.09] bg-[#0d0d0d]">
                <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-4 text-xs font-medium text-white/70">
                  <span className="flex items-center gap-3"><span className="text-[#d7bd83]"><Video size={17} /></span> Add video link</span>
                  <span className="text-lg text-white/35 transition group-open:rotate-45">＋</span>
                </summary>
                <div className="border-t border-white/[0.07] px-4 pb-4 pt-3">
                  <label className="mb-2 block text-[10px] text-white/40">Direct .mp4 URL (optional)</label>
                  <input type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://example.com/video.mp4" className="w-full rounded-xl border border-white/10 bg-black/45 px-3.5 py-3 text-xs text-white outline-none placeholder:text-white/25 focus:border-[#d7bd83]/45" />
                </div>
              </details>

              <button onClick={handleShare} disabled={!selectedImage} className="mt-6 flex w-full items-center justify-center gap-3 rounded-full border border-[#ffe4a8]/80 bg-gradient-to-r from-[#c59a4c] via-[#f2d28a] to-[#c99e52] py-4 text-[15px] font-bold text-[#17120a] shadow-[0_8px_32px_rgba(216,177,99,.2)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35">
                <Send size={17} fill="currentColor" /> Share Post
              </button>
              <p className="pb-3 pt-4 text-center text-[10px] text-white/25">A little moment can make someone’s day.</p>
            </div>
          </main>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// 4. Edit Profile Modal
interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSave: (profile: UserProfile) => void;
}

const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose, profile, onSave }) => {
  const [formData, setFormData] = useState<UserProfile>(profile);
  
  // Reset form data when opening modal with new profile data
  useEffect(() => {
    if (isOpen) {
        setFormData(profile);
    }
  }, [isOpen, profile]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
          const reader = new FileReader();
          reader.onloadend = () => {
              setFormData(prev => ({ ...prev, avatar: reader.result as string }));
          };
          reader.readAsDataURL(file);
      }
  };

  const handleSubmit = () => {
      onSave(formData);
      onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
            initial={{ opacity: 0, y: "100%" }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="fixed inset-0 z-50 bg-black flex flex-col"
        >
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/10 bg-black/80 backdrop-blur-md">
                <button onClick={onClose} className="text-white">Cancel</button>
                <span className="font-bold text-lg">Edit Profile</span>
                <button onClick={handleSubmit} className="text-primary font-bold">Done</button>
            </div>
            
            <div className="p-6 flex flex-col items-center overflow-y-auto pb-32">
                {/* Avatar */}
                <div className="relative mb-8 group cursor-pointer">
                    <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-white/20">
                        <img src={formData.avatar} className="w-full h-full object-cover" />
                    </div>
                    <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-full">
                         <span className="text-3xl leading-none" aria-hidden="true">📸</span>
                    </div>
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
                    <p className="text-primary text-sm font-medium mt-3 text-center absolute top-full left-0 right-0">Change Profile Photo</p>
                </div>

                {/* Form Fields */}
                <div className="w-full space-y-5 mt-4">
                    <div className="space-y-1">
                        <label className="text-xs text-gray-400 ml-1 font-semibold">Name</label>
                        <input name="name" value={formData.name} onChange={handleChange} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs text-gray-400 ml-1 font-semibold">Username</label>
                        <input name="username" value={formData.username} onChange={handleChange} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs text-gray-400 ml-1 font-semibold">Bio</label>
                        <textarea name="bio" value={formData.bio} onChange={handleChange} rows={3} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-all resize-none" />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs text-gray-400 ml-1 font-semibold">Website</label>
                        <input name="website" value={formData.website} onChange={handleChange} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary transition-all" />
                    </div>
                </div>
            </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// 5. Chat Components

interface SharePostDialogProps {
  post: Post;
  currentUserId: string;
  onClose: () => void;
  onShare: (username: string) => Promise<void>;
}
const SharePostDialog: React.FC<SharePostDialogProps> = ({ post, currentUserId, onClose, onShare }) => {
  const [query, setQuery] = useState("");
  const [busyUsername, setBusyUsername] = useState<string | null>(null);
  const [mutualPeople, setMutualPeople] = useState<Array<{ id: string; username: string; display_name: string | null; avatar_url: string | null }>>([]);
  const [loadingPeople, setLoadingPeople] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const loadMutualPeople = async () => {
      if (!currentUserId) { setMutualPeople([]); setLoadingPeople(false); return; }
      setLoadingPeople(true);
      let mutualIds: string[];
      try {
        mutualIds = (await getMutualFollowIds(currentUserId)).filter(id => id !== currentUserId);
      } catch (error) {
        console.error("Could not load mutual-follow suggestions", error);
        if (!cancelled) setLoadingPeople(false);
        return;
      }
      if (!mutualIds.length) { if (!cancelled) { setMutualPeople([]); setLoadingPeople(false); } return; }
      const { data: profiles, error: profilesError } = await supabase
        .from("profiles").select("id,username,display_name,avatar_url").in("id", mutualIds);
      if (profilesError) console.error("Could not load suggested profiles", profilesError);
      if (!cancelled) {
        setMutualPeople((profiles || []).filter(person => person.username).sort((a,b) => (a.display_name || a.username).localeCompare(b.display_name || b.username)));
        setLoadingPeople(false);
      }
    };
    void loadMutualPeople();
    return () => { cancelled = true; };
  }, [currentUserId]);
  const normalizedQuery = query.trim().toLowerCase();
  const available = mutualPeople.filter(person => `${person.display_name || ""} ${person.username}`.toLowerCase().includes(normalizedQuery));
  const isReel = Boolean(post.isReel || post.videoUrl || post.videoKey);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 p-3 backdrop-blur-sm sm:items-center">
      <button type="button" aria-label="Close share dialog" onClick={onClose} className="absolute inset-0 cursor-default" />
      <motion.section initial={{ y: 28, opacity: 0, scale: .98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 20, opacity: 0 }} className="relative z-10 max-h-[82dvh] w-full max-w-md overflow-hidden rounded-[28px] border border-[#e9e1d4] bg-white text-[#28241e] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#eee9e1] px-5 py-4"><div><h2 className="text-base font-semibold">Share {isReel ? "Reel" : "Post"}</h2><p className="mt-0.5 text-[11px] text-[#938979]">Suggested people you follow each other</p></div><button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f5f2ec] text-[#6e6558]">×</button></div>
        <div className="flex items-center gap-3 border-b border-[#eee9e1] p-4"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#171717]">{(post.videoUrl || post.videoKey) ? <video src={post.videoUrl} poster={post.image} muted playsInline className="h-full w-full object-cover" /> : <img src={post.image} alt="" className="h-full w-full object-cover" />}</div><div className="min-w-0"><p className="text-xs font-semibold">@{post.user}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-[#7d7569]">{post.caption || (isReel ? "A reel from My Social" : "A post from My Social")}</p></div><span className="ml-auto shrink-0 rounded-full bg-[#f6f1e8] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-[#92754d]">{isReel ? "Reel" : "Post"}</span></div>
        <div className="p-4"><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Filter suggested people…" className="h-11 w-full rounded-2xl border border-[#e9e3d9] bg-[#faf9f6] px-4 text-sm outline-none focus:border-[#c5a474]" /></div>
        <div className="max-h-[42dvh] overflow-y-auto px-3 pb-3">
          {loadingPeople ? <p className="px-4 py-8 text-center text-xs text-[#938979]">Loading your mutual follows…</p> :
            available.length ? available.map(person => <button key={person.id} type="button" disabled={busyUsername !== null} onClick={async () => { setBusyUsername(person.username); try { await onShare(person.username); } finally { setBusyUsername(null); } }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-[#f8f5ef] disabled:opacity-55">
              {person.avatar_url ? <img src={person.avatar_url} alt="" className="h-11 w-11 rounded-full object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f2ede4] text-sm font-semibold text-[#92754d]">{(person.username || "?").slice(0,1).toUpperCase()}</div>}
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{person.display_name || person.username}</span><span className="mt-0.5 block truncate text-[11px] text-[#968d80]">@{person.username}</span></span>
              <span className="rounded-full bg-[#29251f] px-4 py-2 text-[10px] font-semibold text-white">{busyUsername === person.username ? "Sending…" : "Send"}</span>
            </button>) : <p className="px-4 py-8 text-center text-xs leading-5 text-[#938979]">{mutualPeople.length ? "No matching people." : "No mutual follows yet. People who follow you back will appear here automatically."}</p>}
        </div>
        <div className="border-t border-[#eee9e1] px-5 py-3 text-center text-[10px] text-[#a1988b]">Your mutual follows appear here automatically — no username search required.</div>
      </motion.section>
    </motion.div>
  );
};

// Chat Detail View
interface ChatDetailProps {
  conversation: Conversation;
  currentUserId: string;
  onBack: () => void;
  onSend: (text: string) => void;
  onSendMedia: (file: File | Blob, type: "image" | "audio") => Promise<void>;
}

let activeChatReel: HTMLVideoElement | null = null;

const ChatAutoplayReel: React.FC<{ src: string }> = ({ src }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || typeof IntersectionObserver === "undefined") return;
    let isVisible = false;
    const syncPlayback = () => {
      if (document.visibilityState !== "visible" || !isVisible) {
        video.pause();
        if (activeChatReel === video) activeChatReel = null;
        return;
      }
      if (activeChatReel && activeChatReel !== video) activeChatReel.pause();
      activeChatReel = video;
      video.muted = true;
      void video.play().catch(() => {
        // Browser or connection policy may block autoplay; native controls remain available.
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.65;
      syncPlayback();
    }, { threshold: [0, 0.35, 0.65, 0.85, 1] });
    const onVisibilityChange = () => syncPlayback();
    observer.observe(video);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      video.pause();
      if (activeChatReel === video) activeChatReel = null;
    };
  }, [src]);
  return <video ref={videoRef} src={src} controls muted playsInline preload="metadata" controlsList="nodownload" className="aspect-[4/5] max-h-[390px] min-h-[190px] w-full bg-black object-contain" />;
};

const ChatDetail: React.FC<ChatDetailProps> = ({ conversation, currentUserId, onBack, onSend, onSendMedia }) => {
  const [inputText, setInputText] = useState("");
  const [recording, setRecording] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageQuery, setMessageQuery] = useState("");
  const visibleMessages = conversation.messages.filter((msg) => `${msg.text || ""} ${msg.mediaType || ""} ${msg.isSharedPost ? "shared post" : ""}`.toLowerCase().includes(messageQuery.trim().toLowerCase()));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [conversation.messages]);

  const handleSend = () => { if (inputText.trim()) { onSend(inputText); setInputText(""); } };
  const handleGalleryImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    setMediaBusy(true); try { await onSendMedia(file, "image"); } finally { setMediaBusy(false); }
  };
  const toggleRecording = async () => {
    if (recording && recorderRef.current) { recorderRef.current.stop(); setRecording(false); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); streamRef.current = stream;
      const recorder = new MediaRecorder(stream); recorderRef.current = recorder; const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop()); streamRef.current = null;
        const audio = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        if (audio.size) { setMediaBusy(true); try { await onSendMedia(audio, "audio"); } finally { setMediaBusy(false); } }
      };
      recorder.start(); setRecording(true);
    } catch (error) { console.error("Microphone permission failed", error); window.alert("برای ارسال ویس، دسترسی میکروفون را در مرورگر فعال کن."); }
  };
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);
  useEffect(() => {
    if (!previewImage) return;
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setPreviewImage(null); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewImage]);

  return (
    <motion.div
      initial={{ x: "100%" }}
      animate={{ x: 0 }}
      exit={{ x: "100%" }}
      transition={{ type: "spring", damping: 26, stiffness: 280 }}
      className="chat-shell fixed inset-0 z-[60] flex flex-col overflow-hidden"
    >
      <style>{`
        .chat-shell { background:#f7f6f2; color:#26231e; }
        .chat-header { background:rgba(255,255,255,.92); border-bottom:1px solid rgba(43,35,22,.07); box-shadow:0 8px 28px rgba(34,28,18,.035); backdrop-filter:blur(24px); }
        .chat-icon-btn { display:flex; align-items:center; justify-content:center; border:1px solid #ebe6dc; border-radius:15px; background:#fff; color:#806746; transition:background .2s,border-color .2s,transform .2s; }
        .chat-icon-btn:active,.chat-tool-btn:active { transform:scale(.96); }
        .chat-avatar-status { border-color:#fff; }
        .chat-muted { color:#918a7f; }
        .chat-primary { color:#29251f; }
        .chat-secure-tag { color:#8c7049; background:#f7f2e9; border:1px solid #eee4d3; }
        .chat-message-area { background:radial-gradient(ellipse at 50% 0%,rgba(201,169,119,.10),transparent 42%),#f7f6f2; }
        .chat-date-pill { color:#928878; background:rgba(255,255,255,.82); border-color:#ebe5db; box-shadow:0 4px 18px rgba(35,28,18,.035); }
        .chat-bubble { border:1px solid rgba(49,39,23,.065); border-radius:21px; box-shadow:0 5px 18px rgba(35,28,18,.045); }
        .chat-bubble-outgoing { color:#f8f5ef; background:linear-gradient(145deg,#383229,#24211d); border-color:rgba(201,169,119,.32); border-bottom-right-radius:7px; }
        .chat-bubble-incoming { color:#39342c; background:#fff; border-bottom-left-radius:7px; }
        .chat-outgoing-meta { color:rgba(248,245,239,.58); }
        .chat-composer-wrap { background:rgba(255,255,255,.94); border-top:1px solid rgba(43,35,22,.07); backdrop-filter:blur(24px); }
        .chat-composer { border:1px solid #e9e2d6; background:#fff; box-shadow:0 8px 28px rgba(40,32,20,.055); }
        .chat-tool-btn { display:flex; align-items:center; justify-content:center; border:1px solid #eee5d7; border-radius:50%; background:#faf7f1; color:#92764e; transition:all .2s; }
        .chat-message-input { color:#29251f; }
        .chat-message-input::placeholder { color:#aaa297; }
        .chat-send-btn { background:linear-gradient(145deg,#e7d4b4,#c4a16e); color:#241b10; box-shadow:0 5px 16px rgba(180,143,87,.22); transition:transform .2s,filter .2s; }
        .chat-send-btn:active { transform:scale(.94); }
        html[data-ms-theme="dark"] .chat-shell { background:#0b0b0a; color:#f5f1e9; }
        html[data-ms-theme="dark"] .chat-header { background:rgba(14,14,13,.94); border-bottom-color:rgba(255,255,255,.07); }
        html[data-ms-theme="dark"] .chat-icon-btn { color:#d7bd94; border-color:rgba(255,255,255,.1); background:rgba(255,255,255,.055); }
        html[data-ms-theme="dark"] .chat-avatar-status { border-color:#111; }
        html[data-ms-theme="dark"] .chat-muted { color:#918c82; }
        html[data-ms-theme="dark"] .chat-primary { color:#f5f1e9; }
        html[data-ms-theme="dark"] .chat-secure-tag { color:#d2b88e; background:rgba(212,185,140,.09); border-color:rgba(212,185,140,.16); }
        html[data-ms-theme="dark"] .chat-message-area { background:radial-gradient(ellipse at 50% 0%,rgba(212,185,140,.055),transparent 48%),#10100f; }
        html[data-ms-theme="dark"] .chat-date-pill { color:#aaa294; background:rgba(255,255,255,.035); border-color:rgba(255,255,255,.08); }
        html[data-ms-theme="dark"] .chat-bubble { border-color:rgba(255,255,255,.07); }
        html[data-ms-theme="dark"] .chat-bubble-outgoing { color:#1e1911; background:linear-gradient(145deg,#ead8b8,#c9aa7b); border-color:rgba(255,255,255,.16); }
        html[data-ms-theme="dark"] .chat-bubble-incoming { color:#f0eee9; background:#242321; }
        html[data-ms-theme="dark"] .chat-outgoing-meta { color:rgba(35,27,17,.62); }
        html[data-ms-theme="dark"] .chat-composer-wrap { background:rgba(12,12,11,.96); border-top-color:rgba(255,255,255,.07); }
        html[data-ms-theme="dark"] .chat-composer { background:rgba(255,255,255,.055); border-color:rgba(212,185,140,.2); }
        html[data-ms-theme="dark"] .chat-tool-btn { color:#d4b98c; border-color:rgba(212,185,140,.22); background:rgba(212,185,140,.09); }
        html[data-ms-theme="dark"] .chat-message-input { color:#f7f5f0; }
        html[data-ms-theme="dark"] .chat-message-input::placeholder { color:#77736d; }
        html[data-ms-theme="dark"] .chat-send-btn { background:linear-gradient(145deg,#ead8b8,#bd9965); color:#17130d; }
        .chat-shell { background:#090909; }
        .chat-header { min-height:76px; padding-left:max(16px,env(safe-area-inset-left)); padding-right:max(16px,env(safe-area-inset-right)); background:rgba(12,12,11,.94); border-bottom:1px solid rgba(212,185,140,.12); box-shadow:0 10px 34px rgba(0,0,0,.18); }
        .chat-icon-btn { width:42px; height:42px; border-radius:15px; background:rgba(255,255,255,.045); border-color:rgba(212,185,140,.18); color:#d4b98c; }
        .chat-message-area { background:radial-gradient(ellipse at 50% 0%,rgba(212,185,140,.07),transparent 46%),#0d0d0c; }
        .chat-date-pill { border-radius:999px; letter-spacing:.16em; background:rgba(255,255,255,.035); border-color:rgba(212,185,140,.13); }
        .chat-bubble { box-shadow:0 8px 24px rgba(0,0,0,.13); }
        .chat-bubble-incoming { background:linear-gradient(145deg,#242321,#1b1b19); border-color:rgba(255,255,255,.075); color:#f1eee8; }
        .chat-bubble-outgoing { background:linear-gradient(145deg,#ead8b8,#c7a777); border-color:rgba(255,255,255,.18); color:#1d180f; }
        .chat-composer-wrap { padding-bottom:max(12px,env(safe-area-inset-bottom)); background:rgba(9,9,8,.96); border-top:1px solid rgba(212,185,140,.12); }
        .chat-composer { border-radius:24px; background:rgba(255,255,255,.045); border-color:rgba(212,185,140,.2); box-shadow:0 12px 32px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.04); }
        .chat-tool-btn { width:40px; height:40px; border-color:rgba(212,185,140,.18); background:rgba(212,185,140,.08); }
        .chat-send-btn { min-width:42px; min-height:42px; border-radius:15px; }
        html[data-ms-theme="light"] .chat-shell { background:#f7f6f2; }
        html[data-ms-theme="light"] .chat-header { background:rgba(255,255,255,.94); }
        html[data-ms-theme="light"] .chat-message-area { background:radial-gradient(ellipse at 50% 0%,rgba(201,169,119,.1),transparent 46%),#f7f6f2; }
        html[data-ms-theme="light"] .chat-composer-wrap { background:rgba(255,255,255,.96); }
        html[data-ms-theme="light"] .chat-bubble-incoming { background:#fff; color:#39342c; }
        @media (prefers-reduced-motion:no-preference) {
          .inbox-row, .inbox-new-btn, .chat-icon-btn, .chat-tool-btn, .chat-send-btn { transition-duration:.22s; }
          .chat-bubble { animation:ms-message-in .24s cubic-bezier(.2,.8,.2,1) both; }
          @keyframes ms-message-in { from { opacity:0; transform:translateY(5px) scale(.99); } to { opacity:1; transform:translateY(0) scale(1); } }
        }

        .inbox-screen { color:#28241e; background:transparent; }
        .inbox-eyebrow { color:#a18a67; letter-spacing:.2em; }
        .inbox-title { color:#29251f; letter-spacing:-.04em; }
        .inbox-count { color:#8d7654; background:#f5efe5; border:1px solid #ece1d0; }
        .inbox-new-btn { color:#816745; background:#fff; border:1px solid #ebe4d9; box-shadow:0 5px 18px rgba(45,34,17,.045); }
        .inbox-search { background:#fff; border:1px solid #eae4da; box-shadow:0 5px 20px rgba(40,32,20,.035); }
        .inbox-search input { color:#302b24; }
        .inbox-search input::placeholder { color:#aaa195; }
        .inbox-row { border-bottom:1px solid rgba(52,42,26,.065); transition:background .18s; }
        .inbox-row:active { background:rgba(194,160,108,.08); }
        .inbox-avatar-ring { background:linear-gradient(145deg,#e7d3b1,#b99360); padding:2px; }
        .inbox-avatar-inner { background:#f2eee7; border:2px solid #fff; }
        .inbox-name { color:#302b24; }
        .inbox-preview { color:#928a7e; }
        .inbox-time { color:#a49b8e; }
        .inbox-section-label { color:#9a8b75; letter-spacing:.18em; }
        .inbox-empty { color:#8d8579; }
        html[data-ms-theme="dark"] .inbox-screen { color:#f5f1e9; }
        html[data-ms-theme="dark"] .inbox-title,html[data-ms-theme="dark"] .inbox-name { color:#f5f1e9; }
        html[data-ms-theme="dark"] .inbox-count { color:#d4b98c; background:rgba(212,185,140,.09); border-color:rgba(212,185,140,.16); }
        html[data-ms-theme="dark"] .inbox-new-btn,html[data-ms-theme="dark"] .inbox-search { color:#d4b98c; background:rgba(255,255,255,.045); border-color:rgba(255,255,255,.09); }
        html[data-ms-theme="dark"] .inbox-search input { color:#f5f1e9; }
        html[data-ms-theme="dark"] .inbox-search input::placeholder { color:#817b71; }
        html[data-ms-theme="dark"] .inbox-row { border-bottom-color:rgba(255,255,255,.07); }
        html[data-ms-theme="dark"] .inbox-avatar-inner { background:#292722; border-color:#10100f; }
        html[data-ms-theme="dark"] .inbox-preview,html[data-ms-theme="dark"] .inbox-time,html[data-ms-theme="dark"] .inbox-empty { color:#918a7f; }
        html[data-ms-theme="dark"] .inbox-section-label { color:#a99a82; }
        .app-shell { min-height:100dvh; }
        .app-shell button { -webkit-tap-highlight-color:transparent; }
        .app-shell button:focus-visible,.app-shell a:focus-visible,.app-shell input:focus-visible,.app-shell textarea:focus-visible { outline:2px solid rgba(212,185,140,.82); outline-offset:3px; }
        .app-nav-dock { box-shadow:0 -12px 36px rgba(0,0,0,.12); border-top-color:rgba(212,185,140,.12) !important; }
        .home-welcome,.explore-hero { border-radius:26px; border:1px solid rgba(212,185,140,.14); }
        .explore-tile { border-radius:18px; overflow:hidden; box-shadow:0 8px 24px rgba(0,0,0,.12); }
        .app-shell ::-webkit-scrollbar { width:5px; height:5px; }
        .app-shell ::-webkit-scrollbar-thumb { background:rgba(212,185,140,.22); border-radius:99px; }
        @media (max-width:480px) { .home-screen { padding-bottom:max(70px,calc(62px + env(safe-area-inset-bottom))); } }
      `}</style>
      <header className="chat-header relative z-10 flex items-center gap-3 px-4 pb-3.5 pt-[max(1rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onBack} aria-label="Back to messages" className="chat-icon-btn h-10 w-10 shrink-0">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="relative shrink-0">
          <img src={conversation.user.avatar} alt={conversation.user.name} className="h-11 w-11 rounded-full object-cover ring-2 ring-[#d4b98c]/55 ring-offset-2 ring-offset-white" />
          <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 chat-avatar-status ${conversation.user.isOnline ? "bg-emerald-500" : "bg-zinc-400"}`} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold tracking-tight">{conversation.user.name}</h3>
          <p className="mt-0.5 truncate text-xs chat-muted">{conversation.user.isOnline ? "Active now" : `@${conversation.user.username}`}</p>
        </div>
        <button type="button" onClick={() => { setShowMessageSearch(value => !value); setMessageQuery(""); }} aria-label="Search this conversation" aria-pressed={showMessageSearch} className="chat-icon-btn" style={{width:40,height:40}}><Search className="h-4 w-4" /></button>
        <div className="chat-secure-tag hidden items-center gap-1.5 rounded-full px-3 py-2 text-[10px] font-semibold tracking-wide sm:flex">
          <LockKeyhole className="h-3.5 w-3.5" /> Private conversation
        </div>
      </header>

      {showMessageSearch && <div className="border-b border-white/10 bg-black/20 px-4 py-3"><div className="mx-auto flex max-w-3xl items-center gap-2 rounded-2xl border border-[#d4b98c]/20 bg-white/[0.05] px-3"><Search className="h-4 w-4 shrink-0 text-[#c5a474]" /><input autoFocus value={messageQuery} onChange={event => setMessageQuery(event.target.value)} placeholder="Search in this conversation..." aria-label="Search in this conversation" className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-zinc-500" /><span className="text-[10px] text-zinc-500">{visibleMessages.length}/{conversation.messages.length}</span><button type="button" onClick={() => setMessageQuery("")} aria-label="Clear message search" className="text-zinc-400"><X className="h-4 w-4" /></button></div></div>}

      {previewImage && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-3 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="نمایش تصویر" onClick={() => setPreviewImage(null)}>
          <button type="button" aria-label="بستن تصویر" onClick={() => setPreviewImage(null)} className="absolute right-4 top-5 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white shadow-xl"><span className="text-2xl leading-none" aria-hidden="true">✕</span></button>
          <img src={previewImage} alt="تصویر ارسالی" onClick={event => event.stopPropagation()} className="max-h-[88vh] max-w-full rounded-xl object-contain shadow-2xl" />
        </div>
      )}

      <div className="chat-message-area relative flex-1 overflow-y-auto px-4 pb-5 pt-5">
        <div className="pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 whitespace-nowrap rounded-full border chat-date-pill px-3.5 py-1.5 text-[9px] font-semibold tracking-[.2em]">MESSAGES</div>
        <div className="mx-auto flex max-w-3xl flex-col gap-3 pt-9">
          {conversation.messages.length === 0 && (
            <div className="mx-auto my-auto flex max-w-[260px] flex-col items-center py-16 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] border border-[#d4b98c]/25 bg-[#d4b98c]/10 text-[#c5a474]"><MessageCircle className="h-7 w-7" strokeWidth={1.5} /></div>
              <p className="text-sm font-semibold chat-primary">Start a conversation</p>
              <p className="mt-1 text-xs leading-5 chat-muted">Send a message, photo or voice note to {conversation.user.name}.</p>
            </div>
          )}
          {messageQuery.trim() && visibleMessages.length === 0 && <p className="py-12 text-center text-xs text-zinc-500">No messages match your search.</p>}
          {visibleMessages.map((msg) => {
            const isMe = msg.senderId === currentUserId;
            return (
              <motion.div key={msg.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex w-full ${isMe ? "justify-end" : "justify-start"}`}>
                <div className={`chat-bubble relative max-w-[84%] text-sm leading-6 shadow-sm sm:max-w-[72%] ${msg.isSharedPost ? "!border-0 !bg-transparent !p-0 !shadow-none" : "px-3.5 py-2.5"} ${isMe ? "chat-bubble-outgoing" : "chat-bubble-incoming"}`}>
                  {msg.isSharedPost ? (
                    msg.sharedPost ? (
                      <article className="group relative w-[min(326px,76vw)] overflow-hidden rounded-[24px] border border-[#c9a56d]/45 bg-[#080807] text-white shadow-[0_16px_48px_rgba(0,0,0,.48),0_0_24px_rgba(201,165,109,.10)]">
                        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(132deg,rgba(255,255,255,.055),transparent_22%,transparent_68%,rgba(201,165,109,.055))]" />
                        <div className="relative flex items-center gap-3 border-b border-white/[0.08] bg-white/[0.025] px-3.5 py-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#d4b98c]/55 bg-[radial-gradient(circle_at_30%_20%,rgba(212,185,140,.24),rgba(212,185,140,.04)_65%)] text-[#e0c18f] shadow-[0_0_16px_rgba(212,185,140,.12)]">
                            {msg.sharedPost.mediaType === "video" ? <Clapperboard className="h-[18px] w-[18px]" /> : <ImagePlus className="h-[18px] w-[18px]" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[9px] font-bold tracking-[.2em] text-[#d9b77f]">SHARED {msg.sharedPost.mediaType === "video" ? "REEL" : "POST"}</p>
                            <p className="mt-0.5 truncate text-[13px] font-semibold text-white">@{msg.sharedPost.creator}</p>
                          </div>
                          <span className="rounded-full border border-[#d4b98c]/25 bg-[#d4b98c]/[0.07] px-2.5 py-1 text-[8px] font-semibold tracking-[.12em] text-[#d4b98c]">MY SOCIAL</span>
                        </div>
                        <div className="relative overflow-hidden bg-black">
                          {msg.sharedPost.mediaType === "video" ? (
                            <ChatAutoplayReel src={msg.sharedPost.mediaUrl} />
                          ) : (
                            <img src={msg.sharedPost.mediaUrl} alt={`Post shared by @${msg.sharedPost.creator}`} className="aspect-[4/5] max-h-[390px] min-h-[190px] w-full bg-black object-cover transition-transform duration-500 group-hover:scale-[1.015]" loading="lazy" />
                          )}
                          <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-white/20 bg-black/55 px-3 py-1.5 text-[9px] font-bold tracking-[.16em] text-white shadow-lg backdrop-blur-xl">{msg.sharedPost.mediaType === "video" ? "▶  REEL" : "POST"}</span>
                        </div>
                        {msg.sharedPost.caption && <div className="relative px-4 py-3.5"><p className="line-clamp-3 break-words text-[12px] leading-[1.65] text-white/80">{msg.sharedPost.caption}</p></div>}
                        <div className="relative flex items-center justify-between border-t border-white/[0.08] bg-white/[0.025] px-4 py-2.5">
                          <span className="text-[9px] font-medium tracking-[.13em] text-white/35">SHARED IN CHAT</span>
                          <span className="flex items-center gap-1.5 text-[10px] font-semibold text-[#d9b77f]">Open in My Social <span aria-hidden="true">↗</span></span>
                        </div>
                      </article>
                    ) : <div className="rounded-xl border border-[#d4b98c]/20 bg-[#11110f] px-3 py-3 text-xs text-white/65">This post is unavailable or you don't have permission to view it.</div>
                  ) : msg.mediaType === "image" && msg.mediaUrl ? (
                    <button type="button" onClick={() => setPreviewImage(msg.mediaUrl!)} aria-label="نمایش بزرگ تصویر" className="group block overflow-hidden rounded-[14px] focus:outline-none focus:ring-2 focus:ring-[#d4b98c]">
                      <img src={msg.mediaUrl} alt="Shared image" className="max-h-80 w-full rounded-[14px] object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
                    </button>
                  ) : msg.mediaType === "audio" && msg.mediaUrl ? (
                    <div className="flex min-w-[230px] items-center gap-2.5 py-1">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#d4b98c]/20 text-[#c5a474]"><Mic className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1"><p className="mb-1 text-[10px] font-medium opacity-70">VOICE MESSAGE</p><audio controls src={msg.mediaUrl} className="h-8 w-full max-w-[220px]" /></div>
                    </div>
                  ) : <p className="whitespace-pre-wrap break-words">{msg.text}</p>}
                  <div className={`mt-1 flex items-center justify-end gap-1.5 text-[9px] leading-none ${isMe ? "chat-outgoing-meta" : "chat-muted"}`}>
                    <span>{msg.timestamp instanceof Date && !Number.isNaN(msg.timestamp.getTime()) ? msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}</span>
                    {isMe && <span className="text-xs leading-none" aria-hidden="true">✓✓</span>}
                  </div>
                </div>
              </motion.div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <footer className="chat-composer-wrap px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {recording && <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 px-2 text-xs text-rose-500"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" /> Recording voice · tap stop when finished</div>}
        {mediaBusy && <div className="mx-auto mb-2 max-w-3xl px-2 text-xs chat-muted">Uploading your media…</div>}
        <div className="chat-composer mx-auto flex max-w-3xl items-end gap-2 rounded-[25px] p-2.5">
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleGalleryImage} />
          <button type="button" aria-label="Choose image" disabled={mediaBusy} onClick={() => fileInputRef.current?.click()} className="chat-tool-btn mb-0.5 h-10 w-10 shrink-0"><ImagePlus className="h-[18px] w-[18px]" strokeWidth={1.7} /></button>
          <textarea value={inputText} onChange={(e) => setInputText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }} placeholder="Write a message…" rows={1} className="chat-message-input max-h-28 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-sm leading-5 focus:outline-none" />
          {inputText.trim() ? (
            <button type="button" onClick={handleSend} disabled={mediaBusy} aria-label="Send message" className="chat-send-btn mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full"><Send className="h-[17px] w-[17px]" strokeWidth={2} /></button>
          ) : (
            <button type="button" aria-label={recording ? "Stop recording" : "Record voice"} onClick={toggleRecording} disabled={mediaBusy} className={`mb-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all ${recording ? "bg-rose-500 text-white shadow-lg shadow-rose-500/20" : "chat-tool-btn"}`}>{recording ? <Square className="h-4 w-4 fill-current" /> : <Mic className="h-[18px] w-[18px]" strokeWidth={1.7} />}</button>
          )}
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[9px] tracking-wide chat-muted">MESSAGES ARE PRIVATE · MY SOCIAL</p>
      </footer>
    </motion.div>
  );

};

// Inbox List View
interface InboxViewProps {
  conversations: Conversation[];
  onSelectConversation: (id: string) => void;
  onStartConversation: (username: string) => void;
  onRespondMessageRequest: (conversationId: string, accept: boolean) => void;
  currentUserId: string;
}

const InboxView: React.FC<InboxViewProps> = ({ conversations, onSelectConversation, onStartConversation, onRespondMessageRequest, currentUserId }) => {
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [showNewMessage, setShowNewMessage] = useState(false);
  const [people, setPeople] = useState<Array<{ id: string; username: string; display_name: string | null; avatar_url: string | null }>>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const quickContacts = conversations
    .filter(conv => conv.status === "accepted")
    .slice()
    .sort((a, b) => Number(b.user.isOnline) - Number(a.user.isOnline))
    .slice(0, 8);
  const incomingRequests = conversations.filter((conv) => conv.status === "pending" && conv.requestedBy !== currentUserId);
  const sentRequests = conversations.filter((conv) => conv.status === "pending" && conv.requestedBy === currentUserId);
  const filteredConversations = conversations.filter((conv) => conv.status === "accepted").filter((conv) =>
    (filterMode === "all" || (conv.unreadCount || 0) > 0) &&
    [conv.user.name, conv.user.username, conv.messages[conv.messages.length - 1]?.text ?? ""]
      .some((value) => value.toLowerCase().includes(normalizedQuery))
  );
  const sortedConversations = [...filteredConversations].sort((a, b) => {
    const aTime = a.messages.length ? new Date(a.messages[a.messages.length - 1].timestamp).getTime() : 0;
    const bTime = b.messages.length ? new Date(b.messages[b.messages.length - 1].timestamp).getTime() : 0;
    return bTime - aTime;
  });

  useEffect(() => {
    if (normalizedQuery.length < 2 || !currentUserId) {
      setPeople([]);
      setSearchingPeople(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingPeople(true);
      const safeQuery = normalizedQuery.replace(/[%,()_]/g, "");
      const { data, error } = await supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url")
        .or(`username.ilike.%${safeQuery}%,display_name.ilike.%${safeQuery}%`)
        .neq("id", currentUserId)
        .limit(15);
      if (!cancelled) {
        if (error) {
          console.error("User search failed", error);
          setPeople([]);
        } else {
          setPeople(data || []);
        }
        setSearchingPeople(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [showNewMessage, normalizedQuery, currentUserId]);

  return (
    <div className="inbox-screen min-h-screen pb-32 pt-3">
      <style>{`
        .inbox-screen { color:#f5f1e9; background:#050505; }
        .inbox-eyebrow { color:#c7a66d; letter-spacing:.2em; }
        .inbox-title { color:#fff; letter-spacing:-.045em; }
        .inbox-count { color:#f0ce91; background:rgba(212,169,91,.12); border:1px solid rgba(212,169,91,.25); }
        .inbox-new-btn { color:#f0ce91; background:linear-gradient(145deg,rgba(212,169,91,.18),rgba(255,255,255,.035)); border:1px solid rgba(212,169,91,.32); box-shadow:0 8px 26px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.08); }
        .inbox-search { background:rgba(255,255,255,.045); border:1px solid rgba(212,169,91,.2); box-shadow:0 12px 32px rgba(0,0,0,.2),inset 0 1px 0 rgba(255,255,255,.045); }
        .inbox-search input { color:#f8f5ef; }
        .inbox-search input::placeholder { color:#89837a; }
        .inbox-row { border:1px solid rgba(255,255,255,.065); background:linear-gradient(125deg,rgba(255,255,255,.055),rgba(255,255,255,.018)); box-shadow:inset 0 1px 0 rgba(255,255,255,.035),0 8px 24px rgba(0,0,0,.13); transition:background .18s,border-color .18s,transform .18s; }
        .inbox-row:active { background:rgba(212,169,91,.09); transform:scale(.992); }
        .inbox-avatar-ring { background:linear-gradient(145deg,#ffe0a0,#b17b36 55%,#e6b96f); padding:2px; box-shadow:0 0 0 3px rgba(212,169,91,.07),0 0 18px rgba(212,169,91,.12); }
        .inbox-avatar-inner { background:#171512; border:2px solid #090909; }
        .inbox-name { color:#fff; }
        .inbox-preview { color:#aaa39a; }
        .inbox-time { color:#a69b8a; }
        .inbox-section-label { color:#c3a574; letter-spacing:.18em; }
        .inbox-quick-ring { background:conic-gradient(from 20deg,#f5d28b,#a87532,#e9bb6d,#f5d28b); padding:2px; box-shadow:0 0 18px rgba(212,169,91,.13); }
        .inbox-quick-inner { border:2px solid #080808; background:#171512; }
        .inbox-pill { border:1px solid rgba(255,255,255,.1); background:rgba(255,255,255,.035); color:#c4beb5; }
        .inbox-pill-active { border-color:#e6bd78; background:linear-gradient(135deg,#f1d08f,#b9843d); color:#17120b; box-shadow:0 0 20px rgba(214,170,91,.2); }
        .inbox-screen { max-width:680px; padding-top:max(12px,env(safe-area-inset-top)); }
        .inbox-screen:before { content:""; position:fixed; inset:0 0 auto; height:300px; pointer-events:none; z-index:-1; background:radial-gradient(ellipse at 48% -12%,rgba(212,169,91,.16),transparent 68%); }
        .inbox-title { font-size:clamp(30px,7vw,36px); font-weight:680; }
        .inbox-new-btn { border-radius:17px; }
        .inbox-search { border-radius:19px; min-height:54px; backdrop-filter:blur(18px); }
        .inbox-row { margin:0 12px; width:calc(100% - 24px); padding:13px 12px; border-radius:22px; }
        .inbox-row:hover { background:rgba(255,255,255,.065); border-color:rgba(212,169,91,.2); }
        .inbox-avatar-ring { padding:2px; }
        .inbox-unread-badge { color:#17130d; background:linear-gradient(145deg,#ffe0a0,#c18b43); box-shadow:0 3px 12px rgba(190,153,99,.25); }
        .inbox-screen:before { background:radial-gradient(ellipse at 50% -12%,rgba(212,169,91,.14),transparent 68%); }
        .inbox-screen { max-width:680px; padding-top:max(12px,env(safe-area-inset-top)); }
        .inbox-screen:before { content:""; position:fixed; inset:0 0 auto; height:260px; pointer-events:none; z-index:-1; background:radial-gradient(ellipse at 50% -12%,rgba(212,185,140,.12),transparent 68%); }
        .inbox-title { font-size:clamp(30px,7vw,36px); font-weight:650; letter-spacing:-.055em; }
        .inbox-new-btn { border-radius:16px; background:linear-gradient(145deg,rgba(212,185,140,.16),rgba(255,255,255,.035)); border-color:rgba(212,185,140,.24); box-shadow:0 8px 26px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.08); }
        .inbox-search { border-radius:18px; min-height:52px; background:rgba(255,255,255,.045); border-color:rgba(212,185,140,.17); box-shadow:0 12px 32px rgba(0,0,0,.12),inset 0 1px 0 rgba(255,255,255,.04); backdrop-filter:blur(18px); }
        .inbox-row { margin:0 12px; width:calc(100% - 24px); padding:14px 12px; border:1px solid transparent; border-radius:19px; }
        .inbox-row:hover { background:rgba(255,255,255,.035); border-color:rgba(212,185,140,.11); }
        .inbox-avatar-ring { padding:1.5px; box-shadow:0 0 0 4px rgba(212,185,140,.035); }
        .inbox-unread-badge { color:#17130d; background:linear-gradient(145deg,#ead8b8,#c3a171); box-shadow:0 3px 12px rgba(190,153,99,.18); }
        html[data-ms-theme="dark"] .inbox-screen { background:transparent; }
        html[data-ms-theme="dark"] .inbox-search { background:rgba(255,255,255,.045); }
        html[data-ms-theme="dark"] .inbox-new-btn { background:linear-gradient(145deg,rgba(212,185,140,.17),rgba(255,255,255,.035)); }
        html[data-ms-theme="light"] .inbox-screen:before { background:radial-gradient(ellipse at 50% -12%,rgba(212,185,140,.12),transparent 68%); }
        html[data-ms-theme="light"] .inbox-search { background:rgba(255,255,255,.9); }
        html[data-ms-theme="light"] .inbox-row:hover { background:rgba(201,169,119,.07); }

      `}</style>
      <div className="mb-3 flex items-center justify-between px-5 pb-2 pt-4">
        <div>
          <p className="inbox-eyebrow mb-1.5 text-[9px] font-bold tracking-[.24em]">PRIVATE MESSAGING</p>
          <h1 className="bg-gradient-to-r from-[#fff1cf] via-[#e3bd78] to-[#a87532] bg-clip-text text-[31px] font-bold leading-none tracking-[-.055em] text-transparent">Messages</h1>
          <p className="mt-2 text-[11px] text-zinc-500">Your conversations, beautifully connected</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => document.querySelector<HTMLInputElement>(".inbox-search input")?.focus()} aria-label="Search messages" className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[.045] text-zinc-200 transition active:scale-95"><Search className="h-5 w-5" /></button>
          <button type="button" onClick={() => { setShowNewMessage((value) => !value); setQuery(""); setPeople([]); }} aria-label={showNewMessage ? "Close new message" : "Start a conversation"} aria-expanded={showNewMessage} className="inbox-new-btn flex h-11 w-11 items-center justify-center rounded-2xl transition-all active:scale-95">
            {showNewMessage ? <X className="h-5 w-5" /> : <Pencil className="h-5 w-5" strokeWidth={1.8} />}
          </button>
        </div>
      </div>

      {showNewMessage && (
        <div className="mx-4 mb-4 rounded-2xl border border-gold/20 bg-gold/[0.06] px-4 py-3">
          <p className="text-sm font-semibold text-white">New message</p>
          <p className="text-xs text-zinc-400 mt-1">Search by username to start a real conversation.</p>
        </div>
      )}

      {!showNewMessage && quickContacts.length > 0 && (
        <div className="mb-4 border-b border-[#d6a85d]/15 pb-4 pt-1">
          <div className="mb-3 flex items-center justify-between px-5"><p className="inbox-section-label text-[9px] font-bold uppercase">Quick access</p><span className="text-[10px] text-zinc-600">Recent & active</span></div>
          <div className="flex gap-4 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {quickContacts.map((conv) => (
              <button key={conv.id} type="button" onClick={() => onSelectConversation(conv.id)} className="flex w-[62px] shrink-0 flex-col items-center gap-2">
                <span className="inbox-quick-ring relative h-[58px] w-[58px] rounded-full">
                  <span className="inbox-quick-inner block h-full w-full overflow-hidden rounded-full p-[2px]">
                    {conv.user.avatar ? <img src={conv.user.avatar} alt="" loading="lazy" className="h-full w-full rounded-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-[#e8c27e]">{conv.user.name.slice(0,1).toUpperCase()}</span>}
                  </span>
                  {conv.user.isOnline && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-[#080808] bg-emerald-400" />}
                </span>
                <span className="max-w-full truncate text-[10px] text-zinc-300">{conv.user.name.split(" ")[0]}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mb-5 px-5">
        <div className="inbox-search relative flex items-center rounded-2xl px-3.5">
          <Search className="h-[17px] w-[17px] shrink-0 text-[#a28a66]" strokeWidth={1.8} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={showNewMessage ? "Search username..." : "Search messages or people"}
            aria-label="Search messages or people"
            className="w-full bg-transparent py-3.5 pl-3 pr-9 text-[13px] focus:outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-400 hover:text-[#92764e]">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {showNewMessage ? (
        <div className="space-y-1 px-2">
          {normalizedQuery.length < 2 ? (
            <p className="px-4 py-8 text-center text-xs text-zinc-500">Enter at least 2 characters to search users.</p>
          ) : searchingPeople ? (
            <p className="px-4 py-8 text-center text-xs text-zinc-500">Searching accounts...</p>
          ) : people.length ? people.map((person) => (
            <button key={person.id} type="button"
              onClick={() => { onStartConversation(person.username); setShowNewMessage(false); setQuery(""); }}
              className="w-full flex items-center gap-3 px-4 py-3 text-left rounded-xl hover:bg-white/[0.05]">
              {person.avatar_url ? (
                <img src={person.avatar_url} alt="" className="w-11 h-11 rounded-full object-cover" />
              ) : (
                <div className="w-11 h-11 rounded-full bg-zinc-800 flex items-center justify-center text-white">
                  {(person.username || "?").slice(0,1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#302b24] truncate">{person.display_name || person.username}</p>
                <p className="text-xs text-zinc-500">@{person.username}</p>
              </div>
              <span className="ml-auto text-xs text-gold">Message</span>
            </button>
          )) : (
            <p className="px-4 py-8 text-center text-sm text-zinc-400">No accounts found.</p>
          )}
        </div>
      ) : (
        <>
          {normalizedQuery.length >= 2 && (
            <section className="mx-4 mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="px-1 pb-2 text-xs font-semibold text-zinc-400">Matching accounts</p>
              {searchingPeople ? (
                <p className="px-2 py-3 text-xs text-zinc-500">Searching accounts...</p>
              ) : people.length ? people.map((person) => (
                <button key={person.id} type="button"
                  onClick={() => { void onStartConversation(person.username); setQuery(""); setPeople([]); setShowNewMessage(false); }}
                  className="w-full flex items-center gap-3 px-2 py-3 text-left rounded-xl hover:bg-white/[0.05]">
                  {person.avatar_url ? <img src={person.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" /> : <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center">{(person.username || "?").slice(0,1).toUpperCase()}</div>}
                  <div className="min-w-0"><p className="text-sm font-semibold text-white truncate">{person.display_name || person.username}</p><p className="text-xs text-zinc-500">@{person.username}</p></div>
                  <span className="ml-auto text-xs text-gold">Message</span>
                </button>
              )) : !searchingPeople ? <p className="px-2 py-3 text-xs text-zinc-500">No matching accounts.</p> : null}
            </section>
          )}
          {sentRequests.length > 0 && (
            <section className="mx-5 mb-5 rounded-2xl border border-[#eae3d8] bg-white/75 p-4 shadow-[0_6px_24px_rgba(40,32,20,.035)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#302b24]">Sent requests</h2>
                <span className="text-xs text-zinc-500">{sentRequests.length}</span>
              </div>
              <div className="space-y-3">
                {sentRequests.map((request) => (
                  <div key={request.id} className="flex items-center gap-3">
                    {request.user.avatar ? <img src={request.user.avatar} alt="" className="w-10 h-10 rounded-full object-cover" /> : <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center">{request.user.name.slice(0,1).toUpperCase()}</div>}
                    <div className="min-w-0 flex-1"><p className="text-sm text-[#302b24] truncate">{request.user.name}</p><p className="text-xs text-zinc-500">@{request.user.username}</p></div>
                    <span className="text-xs text-zinc-500">Awaiting response</span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {incomingRequests.length > 0 && (
            <section className="mx-5 mb-5 rounded-2xl border border-[#eadcc5] bg-[#faf6ef] p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-[#302b24]">Message requests</h2>
                <span className="text-xs text-gold">{incomingRequests.length}</span>
              </div>
              <div className="space-y-3">
                {incomingRequests.map((request) => (
                  <div key={request.id} className="flex items-center gap-3">
                    {request.user.avatar ? <img src={request.user.avatar} alt="" className="w-10 h-10 rounded-full object-cover" /> : <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center">{request.user.name.slice(0,1).toUpperCase()}</div>}
                    <div className="min-w-0 flex-1"><p className="text-sm text-[#302b24] truncate">{request.user.name}</p><p className="text-xs text-zinc-500">@{request.user.username}</p></div>
                    <button type="button" onClick={() => onRespondMessageRequest(request.id, false)} className="px-3 py-2 rounded-lg text-xs text-zinc-300 bg-white/5">Decline</button>
                    <button type="button" onClick={() => onRespondMessageRequest(request.id, true)} className="px-3 py-2 rounded-lg text-xs font-semibold bg-gold text-black">Accept</button>
                  </div>
                ))}
              </div>
            </section>
          )}
          <div className="mb-4 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
            <button type="button" onClick={() => setFilterMode("all")} aria-pressed={filterMode === "all"} className={`inbox-pill ${filterMode === "all" ? "inbox-pill-active" : ""} flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-semibold transition-all`}><MessageCircle className="h-3.5 w-3.5" />All chats <span className="opacity-70">{conversations.filter(c => c.status === "accepted").length}</span></button>
            <button type="button" onClick={() => setFilterMode("unread")} aria-pressed={filterMode === "unread"} className={`inbox-pill ${filterMode === "unread" ? "inbox-pill-active" : ""} flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-semibold transition-all`}><span className="h-2 w-2 rounded-full bg-[#e6bd78]" />Unread <span className="opacity-70">{conversations.filter(c => c.status === "accepted" && (c.unreadCount || 0) > 0).length}</span></button>
            <button type="button" onClick={() => { setShowNewMessage(true); setQuery(""); setPeople([]); }} className="inbox-pill flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-[11px] font-semibold"><Plus className="h-3.5 w-3.5" />New chat</button>
          </div>
          <div className="flex items-center justify-between px-5 pb-2.5">
            <h2 className="inbox-section-label text-[9px] font-bold uppercase tracking-[.2em]">Your conversations</h2>
            {normalizedQuery && <span className="text-[11px] text-zinc-500">{filteredConversations.length} found</span>}
          </div>
          <div className="space-y-1">
            {sortedConversations.map((conv) => (
              <button key={conv.id} type="button"
                onClick={() => onSelectConversation(conv.id)}
                className="inbox-row flex w-full items-center px-5 py-3.5 text-left">
                <div className="relative mr-3.5 shrink-0">
                  <div className="inbox-avatar-ring h-[54px] w-[54px] rounded-full">
                    {conv.user.avatar ? <img src={conv.user.avatar} alt="" className="inbox-avatar-inner h-full w-full rounded-full object-cover" /> :
                      <div className="inbox-avatar-inner flex h-full w-full items-center justify-center rounded-full text-base font-semibold text-[#9a805b]">{conv.user.name.slice(0, 1).toUpperCase()}</div>}
                  </div>
                  {conv.user.isOnline && <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-[2.5px] border-white bg-emerald-500" />}
                </div>
                <div className="min-w-0 flex-1 py-1">
                  <div className="flex justify-between items-baseline mb-1 gap-3">
                    <h3 className="inbox-name truncate text-[13px] font-semibold tracking-tight">{conv.user.name}</h3>
                    <span className="inbox-time shrink-0 text-[10px]">
                      {conv.messages.length > 0 && new Date(conv.messages[conv.messages.length - 1].timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <p className="inbox-preview mt-1 min-w-0 flex-1 truncate text-[11px] leading-5">
                    {conv.messages.length > 0 ? `${conv.messages[conv.messages.length - 1].senderId === currentUserId ? "You: " : ""}${conv.messages[conv.messages.length - 1].mediaType === "image" ? "Photo" : conv.messages[conv.messages.length - 1].mediaType === "audio" ? "Voice message" : conv.messages[conv.messages.length - 1].text}` : "Start a conversation"}
                    </p>
                    {(conv.unreadCount || 0) > 0 && <span className="inbox-unread-badge mt-1 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[9px] font-bold">{conv.unreadCount}</span>}
                  </div>
                </div>
              </button>
            ))}
            {filteredConversations.length === 0 && (
              <div className="inbox-empty px-6 py-14 text-center">
                <Search className="mx-auto mb-3 h-7 w-7 opacity-45" strokeWidth={1.5} />
                <p className="text-sm font-medium">No conversations found</p>
                <p className="mt-1 text-xs">Try another name or keyword.</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

// 6. Explore View
const EXPLORE_CATEGORIES = ["For you", "Reels", "Tech", "Art", "Style", "Architecture", "Nature", "Sport", "Music", "Food"];

const MOCK_EXPLORE_POSTS: Post[] = [];

const formatCount = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

const TOPIC_RULES: { topic: string; pattern: RegExp }[] = [
  { topic: "Tech", pattern: /tech|future|workspace|setup|code|digital|cyber|guru/i },
  { topic: "Art", pattern: /art|abstract|gallery|paint|creative|thought/i },
  { topic: "Architecture", pattern: /urban|architect|concrete|interior|cozy|geometry|space|decor/i },
  { topic: "Style", pattern: /fashion|style|minimal|collection|outfit|design/i },
  { topic: "Nature", pattern: /nature|mountain|alps|forest|peaceful|escape|wild|breathe|wander/i },
  { topic: "Sport", pattern: /fitness|sport|grind|limits|push/i },
  { topic: "Music", pattern: /music|concert|live|vibe/i },
  { topic: "Food", pattern: /food|coffee|breakfast|brew|delicious|eat/i },
];

const topicOf = (post: Post): string => {
  const text = `${post.caption} ${post.user}`;
  const match = TOPIC_RULES.find((rule) => rule.pattern.test(text));
  return match ? match.topic : "Lifestyle";
};

interface ExploreState {
  interests: Record<string, number>;
  seen: Array<number | string>;
  hidden: Array<number | string>;
  likes: Record<string, boolean>;
}

const EXPLORE_KEY = "aura_explore_v1";

const loadExploreState = (): ExploreState => {
  try {
    const raw = localStorage.getItem(EXPLORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        interests: parsed.interests ?? {},
        seen: Array.isArray(parsed.seen) ? parsed.seen : [],
        hidden: Array.isArray(parsed.hidden) ? parsed.hidden : [],
        likes: parsed.likes ?? {},
      };
    }
  } catch (e) {
    console.error("Failed to read explore state", e);
  }
  return { interests: {}, seen: [], hidden: [], likes: {} };
};

const saveExploreState = (state: ExploreState) => {
  try {
    localStorage.setItem(EXPLORE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error("Failed to save explore state", e);
  }
};

const bumpInterest = (interests: Record<string, number>, topic: string, delta: number) => ({
  ...interests,
  [topic]: (interests[topic] ?? 0) + delta,
});


// Ranks posts by learned interests, likes and a per-session jitter.
// Posts shown in earlier visits (penalty list) drop down so the feed rotates.
const rankPosts = (
  posts: Post[],
  state: ExploreState,
  previouslySeen: Array<number | string>,
  jitter: Record<string, number>
): Post[] =>
  posts
    .filter((p) => !state.hidden.includes(p.id))
    .map((p) => {
      const interest = state.interests[topicOf(p)] ?? 0;
      const liked = state.likes[p.id] ?? p.liked;
      const score =
        interest * 2 +
        (liked ? 2 : 0) -
        (previouslySeen.includes(p.id) ? 6 : 0) +
        (jitter[p.id] ?? 0);
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.p);

const ExploreReelPreview: React.FC<{ post: Post }> = ({ post }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const video = container.querySelector("video");
    if (!video) return;

    video.muted = true;
    video.playsInline = true;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          video.play().catch(() => undefined);
        } else {
          video.pause();
        }
      });
    }, { threshold: [0, 0.6, 1] });

    observer.observe(container);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [post.videoKey, post.videoUrl]);

  return (
    <div ref={containerRef} className="absolute inset-0 bg-black">
      <img src={post.image} alt={post.caption} loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
      {(post.videoUrl || post.videoKey) && (
        <StoredVideo
          videoKey={post.videoKey}
          videoUrl={post.videoUrl}
          poster={post.image}
          muted
          loop
          playsInline
          autoPlay
          preload="metadata"
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
    </div>
  );
};

const ExploreView: React.FC<{
  savedPostIds: Array<number | string>;
  onToggleSave: (postId: number | string) => void;
  following: string[];
  onToggleFollow: (username: string) => void;
  currentUsername: string;
  onDeletePost: (id: number | string) => void;
  onOpenUser: (username: string) => void;
  onSharePost: (post: Post) => void;
}> = ({ savedPostIds, onToggleSave, following, onToggleFollow, currentUsername, onDeletePost, onOpenUser, onSharePost }) => {
  const [state, setState] = useState<ExploreState>(() => loadExploreState());
  // Snapshot of what was seen in earlier visits, used for rotation this session.
  const previouslySeen = useRef<Array<number | string>>(state.seen);
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [jitter, setJitter] = useState<Record<string, number>>({});
  const [activeCategory, setActiveCategory] = useState("For you");
  const [query, setQuery] = useState("");
  const [matchingPeople, setMatchingPeople] = useState<Array<{ id: string; username: string; display_name: string | null; avatar_url: string | null }>>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionComments, setSessionComments] = useState<Record<string, Comment[]>>({});
  const [draftComment, setDraftComment] = useState("");

  const update = (fn: (prev: ExploreState) => ExploreState) =>
    setState((prev) => {
      const next = fn(prev);
      saveExploreState(next);
      return next;
    });

  useEffect(() => {
    let loaded: Post[] = [];
    const stored = localStorage.getItem("aura_posts_v2");
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          loaded = parsed
            .filter((p: Post) => p.image)
            .map((p: Post) => p.id === 1009 ? { ...p, image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&auto=format&fit=crop&q=85" } : p);
          // Persist the repaired URL so the stale broken image is not reused next visit.
          localStorage.setItem("aura_posts_v2", JSON.stringify(loaded));
        }
      } catch (e) {
        console.error("Failed to load posts in Explore", e);
      }
    }

    // Remove duplicates by id and by image so the same clip never repeats.
    const ids = new Set<number>();
    const images = new Set<string>();
    const unique = [...loaded].filter((p) => {
      if (ids.has(p.id) || images.has(p.image)) return false;
      ids.add(p.id);
      images.add(p.image);
      return true;
    });

    const nextJitter = Object.fromEntries(unique.map((p) => [p.id, Math.random() * 3]));
    setAllPosts(unique);
    setJitter(nextJitter);

    const shownNow = rankPosts(unique, state, previouslySeen.current, nextJitter)
      .slice(0, 12)
      .map((p) => p.id);
    update((prev) => ({ ...prev, seen: [...prev.seen, ...shownNow].slice(-80) }));

    const timer = setTimeout(() => setIsLoading(false), 450);
    return () => clearTimeout(timer);
  }, []);

  const ranked = rankPosts(allPosts, state, previouslySeen.current, jitter);
  const normalizedQuery = query.trim().toLowerCase();

  useEffect(() => {
    if (normalizedQuery.length < 2) {
      setMatchingPeople([]);
      setSearchingPeople(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingPeople(true);
      const safeQuery = normalizedQuery.replace(/[%,()_]/g, "");
      const { data, error } = await supabase
        .from("profiles")
        .select("id,username,display_name,avatar_url")
        .or(`username.ilike.%${safeQuery}%,display_name.ilike.%${safeQuery}%`)
        .limit(12);
      if (!cancelled) {
        if (error) {
          console.error("Explore account search failed", error);
          setMatchingPeople([]);
        } else {
          setMatchingPeople((data || []).filter((person) => person.username?.toLowerCase() !== currentUsername.toLowerCase()));
        }
        setSearchingPeople(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [normalizedQuery, currentUsername]);

  const visiblePosts = ranked.filter((post) => {
    if (activeCategory === "Reels" && !post.isReel) return false;
    if (activeCategory !== "For you" && activeCategory !== "Reels" && topicOf(post) !== activeCategory) return false;
    if (normalizedQuery) {
      const haystack = `${post.caption} ${post.user}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });

  const isLiked = (post: Post) => state.likes[post.id] ?? post.liked;
  const likeCount = (post: Post) => {
    const delta = isLiked(post) === post.liked ? 0 : isLiked(post) ? 1 : -1;
    return post.likes + delta;
  };

  const toggleLike = (post: Post) => {
    const nextLiked = !isLiked(post);
    update((prev) => ({
      ...prev,
      likes: { ...prev.likes, [post.id]: nextLiked },
      interests: bumpInterest(prev.interests, topicOf(post), nextLiked ? 3 : -3),
    }));
  };

  const openPost = (post: Post) => {
    setSelectedPost(post);
    setMenuOpen(false);
    setDraftComment("");
    update((prev) => ({ ...prev, interests: bumpInterest(prev.interests, topicOf(post), 1) }));
  };

  const toggleSave = (post: Post) => {
    const wasSaved = savedPostIds.includes(post.id);
    onToggleSave(post.id);
    update((prev) => ({
      ...prev,
      interests: bumpInterest(prev.interests, topicOf(post), wasSaved ? -4 : 4),
    }));
  };

  const markNotInterested = (post: Post) => {
    update((prev) => ({
      ...prev,
      hidden: [...prev.hidden.filter((id) => id !== post.id), post.id].slice(-200),
      interests: bumpInterest(prev.interests, topicOf(post), -3),
    }));
    setSelectedPost(null);
    setMenuOpen(false);
  };

  const pickCategory = (category: string) => {
    setActiveCategory(category);
    if (category !== "For you" && category !== "Reels") {
      update((prev) => ({ ...prev, interests: bumpInterest(prev.interests, category, 1) }));
    }
  };

  const submitComment = () => {
    if (!selectedPost || !draftComment.trim()) return;
    const comment: Comment = { id: Date.now(), user: "alex_designs", text: draftComment.trim() };
    setSessionComments((prev) => ({
      ...prev,
      [selectedPost.id]: [...(prev[selectedPost.id] ?? []), comment],
    }));
    setDraftComment("");
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="explore-screen max-w-6xl mx-auto pb-36">
      <header className="explore-header sticky top-0 z-20 px-4 pt-5 pb-4">
        <div className="mb-4 flex items-center justify-between px-1 pt-1">
          <h2 className="text-[25px] font-semibold tracking-[-0.04em] text-white">Explore<span className="text-[#d4b98c]">.</span></h2>
          <span className="text-[10px] font-medium tabular-nums text-zinc-500">{isLoading ? " " : `${visiblePosts.length} posts`}</span>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
            strokeWidth={1.25}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search captions or creators"
            aria-label="Search captions or creators"
            className="w-full h-11 rounded-full bg-white/[0.04] border border-white/[0.08] pl-10 pr-10 text-[13px] tracking-wide placeholder:text-zinc-600 focus:outline-none focus:border-gold/50 focus:bg-white/[0.06] transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
            >
              <span className="text-base leading-none" aria-hidden="true">✕</span>
            </button>
          )}
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-1">
          {EXPLORE_CATEGORIES.map((category) => {
            const isActive = activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                aria-pressed={isActive}
                onClick={() => pickCategory(category)}
                className={`explore-category shrink-0 h-9 px-4 rounded-full text-[10px] uppercase tracking-[0.14em] font-semibold transition-all duration-200 ${
                  isActive
                    ? "bg-[#d4b98c] text-[#100e0b] shadow-[0_5px_18px_rgba(212,185,140,.18)]"
                    : "border border-white/[0.09] bg-white/[0.025] text-zinc-400 hover:text-white hover:border-white/20"
                }`}
              >
                {category}
              </button>
            );
          })}
        </div>

      </header>

      {normalizedQuery.length >= 2 && (
        <section className="mx-3 mt-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="text-xs font-semibold text-zinc-300">Accounts</p>
            {searchingPeople && <span className="text-[10px] text-zinc-500">Searching...</span>}
          </div>
          {matchingPeople.length ? matchingPeople.map((person) => (
            <button key={person.id} type="button" onClick={() => onOpenUser(person.username)}
              className="w-full flex items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-white/[0.05]">
              {person.avatar_url ? <img src={person.avatar_url} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="h-10 w-10 rounded-full bg-zinc-800 flex items-center justify-center text-white">{(person.username || "?").slice(0,1).toUpperCase()}</div>}
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{person.display_name || person.username}</p><p className="text-xs text-zinc-500">@{person.username}</p></div>
              <span className="ml-auto text-xs text-gold">View profile</span>
            </button>
          )) : !searchingPeople ? <p className="px-2 py-3 text-xs text-zinc-500">No matching accounts.</p> : null}
        </section>
      )}

      <div className="px-1 pt-1">
        {isLoading ? (
          <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1 md:gap-2">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="aspect-square rounded-lg bg-white/[0.04] animate-pulse" />
            ))}
          </div>
        ) : visiblePosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-24 px-6">
            <p className="font-display text-2xl">Nothing here yet</p>
            <p className="text-sm text-zinc-500 mt-2">
              {normalizedQuery ? `No results for "${query.trim()}".` : "Try another category."}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveCategory("For you");
              }}
              className="mt-5 h-9 px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-sm transition"
            >
              Reset
            </button>
          </div>
        ) : (
          <div className="explore-masonry columns-2 sm:columns-3 md:columns-4 lg:columns-5 gap-2.5 [column-fill:_balance] px-2">
            {visiblePosts.map((post, idx) => (
              <motion.button
                key={post.id}
                type="button"
                onClick={() => openPost(post)}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.02, 0.3) }}
                aria-label={`Open post by ${post.user}`}
                className={`explore-tile group relative mb-2.5 inline-block w-full break-inside-avoid overflow-hidden bg-zinc-950 ring-1 ring-white/[0.07] shadow-[0_8px_24px_rgba(0,0,0,.22)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d4b98c]/70 ${
                  post.isReel ? "aspect-[9/16] rounded-[20px]" : idx % 4 === 1 ? "aspect-[4/5] rounded-[20px]" : "aspect-square rounded-[20px]"
                }`}
              >
                {post.isReel ? (
                  <ExploreReelPreview post={post} />
                ) : (
                  <img
                    src={post.image}
                    alt={post.caption}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                )}
                <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/0 to-black/10 opacity-90" />
                <span className="pointer-events-none absolute bottom-0 left-0 right-0 p-3 text-left">
                  <span className="block truncate text-[10px] font-semibold text-white drop-shadow">{post.user}</span>
                  <span className="mt-1 block line-clamp-2 text-[9px] leading-relaxed text-white/75">{post.caption}</span>
                </span>
                {post.isReel && (
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/55 px-2 py-1 text-[8px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md">
                    <span aria-hidden="true">🎬</span> Reel
                  </span>
                )}
                {isLiked(post) && (
                  <Heart className="absolute bottom-2 left-2 w-3.5 h-3.5 text-gold fill-gold" strokeWidth={1.25} aria-label="Liked" />
                )}
              </motion.button>
            ))}
          </div>
        )}
      </div>

      {/* Post detail */}
      <AnimatePresence>
        {selectedPost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
          >
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setSelectedPost(null)} />

            <motion.div
              initial={{ scale: 0.97, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.97, opacity: 0, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-4xl bg-[#0c0c0c] rounded-2xl overflow-hidden flex flex-col md:flex-row max-h-[90vh] border border-white/[0.08]"
            >
              <div className="md:flex-1 bg-black flex items-center justify-center min-h-[280px]">
                {(selectedPost.videoUrl || selectedPost.videoKey) ? (
                  <StoredVideo videoKey={selectedPost.videoKey} videoUrl={selectedPost.videoUrl} poster={selectedPost.image} className="max-h-[90vh] w-full object-contain" controls />
                ) : (
                  <img src={selectedPost.image} alt={selectedPost.caption} className="max-h-[90vh] w-full object-contain" />
                )}
              </div>

              <div className="w-full md:w-[38%] flex flex-col max-h-[90vh] md:max-h-none">
                <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.06]">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={selectedPost.avatar} alt="" className="w-9 h-9 rounded-full object-cover ring-1 ring-white/10" />
                    <button type="button" onClick={() => { const u = selectedPost.user; setSelectedPost(null); onOpenUser(u); }} className="text-sm font-medium truncate hover:underline underline-offset-4">{selectedPost.user}</button>
                    {selectedPost.user !== currentUsername && (
                      <button
                        type="button"
                        onClick={() => onToggleFollow(selectedPost.user)}
                        className={`ml-2 text-[10px] uppercase tracking-[0.16em] px-3 h-6 rounded-full border transition ${
                          following.includes(selectedPost.user) ? "border-white/15 text-zinc-400" : "border-gold/60 text-gold"
                        }`}
                      >
                        {following.includes(selectedPost.user) ? "Following" : "Follow"}
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {selectedPost.user === currentUsername && (
                      <button
                        type="button"
                        aria-label="Delete post"
                        onClick={() => {
                          if (window.confirm("Delete this post?")) {
                            onDeletePost(selectedPost.id);
                            setSelectedPost(null);
                          }
                        }}
                        className="p-2 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-white/10 transition"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    )}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setMenuOpen((v) => !v)}
                        aria-label="More options"
                        aria-expanded={menuOpen}
                        className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
                      >
                        <span className="text-xl leading-none" aria-hidden="true">⋯</span>
                      </button>
                      {menuOpen && (
                        <div className="absolute right-0 top-full mt-1 w-52 rounded-xl border border-white/[0.08] bg-[#141414] p-1 shadow-2xl z-20">
                          <button
                            type="button"
                            onClick={() => markNotInterested(selectedPost)}
                            className="w-full text-left px-3 py-2 rounded-lg text-sm text-zinc-200 hover:bg-white/[0.06]"
                          >
                            Not interested
                          </button>
                          <p className="px-3 pb-2 pt-1 text-[11px] text-zinc-500">
                            Hides this post and shows fewer like it.
                          </p>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPost(null)}
                      aria-label="Close"
                      className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
                    >
                      <span className="text-xl leading-none" aria-hidden="true">✕</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 no-scrollbar">
                  <p className="text-sm text-zinc-200 leading-relaxed">
                    <span className="font-medium text-white mr-2">{selectedPost.user}</span>
                    {selectedPost.caption}
                  </p>

                  <div className="space-y-4">
                    {[...(selectedPost.comments ?? []), ...(sessionComments[selectedPost.id] ?? [])].length === 0 ? (
                      <p className="text-sm text-zinc-500">No comments yet.</p>
                    ) : (
                      [...(selectedPost.comments ?? []), ...(sessionComments[selectedPost.id] ?? [])].map((c) => (
                        <p key={c.id} className="text-sm text-zinc-300">
                          <span className="font-medium text-white mr-2">{c.user}</span>
                          {c.text}
                        </p>
                      ))
                    )}
                  </div>
                </div>

                <div className="px-5 py-4 border-t border-white/[0.06] space-y-3">
                  <div className="flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => toggleLike(selectedPost)}
                      aria-label={isLiked(selectedPost) ? "Unlike" : "Like"}
                      aria-pressed={isLiked(selectedPost)}
                      className="transition-transform active:scale-90"
                    >
                      <Heart className={`w-6 h-6 transition-colors ${isLiked(selectedPost) ? "text-gold fill-gold" : "text-white"}`} strokeWidth={1.25} />
                    </button>
                    <button type="button" onClick={() => onSharePost(selectedPost)} aria-label="Share post in direct message" className="transition-transform active:scale-90">
                      <Send className="h-6 w-6 text-white" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSave(selectedPost)}
                      aria-label={savedPostIds.includes(selectedPost.id) ? "Remove from saved" : "Save"}
                      aria-pressed={savedPostIds.includes(selectedPost.id)}
                      className="ml-auto transition-transform active:scale-90"
                    >
                      <span className={`text-[24px] leading-none transition-transform duration-200 ${savedPostIds.includes(selectedPost.id) ? "scale-110" : "grayscale brightness-0 invert"}`} aria-hidden="true">🔖</span>
                    </button>
                  </div>
                  <p className="text-sm font-medium">{formatCount(likeCount(selectedPost))} likes</p>

                  <form
                    className="flex items-center gap-3 pt-3 border-t border-white/[0.06]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      submitComment();
                    }}
                  >
                    <input
                      value={draftComment}
                      onChange={(e) => setDraftComment(e.target.value)}
                      placeholder="Add a comment"
                      aria-label="Add a comment"
                      className="flex-1 bg-transparent text-sm placeholder:text-zinc-600 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!draftComment.trim()}
                      className="text-sm text-gold font-medium disabled:opacity-30 transition"
                    >
                      Post
                    </button>
                  </form>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

// Full-screen, vertically-snapping Reels experience backed by uploaded video posts.
interface ReelsViewProps {
  posts: Post[];
  currentUsername: string;
  following: string[];
  onToggleFollow: (username: string) => void;
  onOpenUser: (username: string) => void;
  onLike: (username: string, postId: number | string, liked: boolean) => void;
  onExplore: () => void;
  onSharePost: (post: Post) => void;
}
const ReelsView: React.FC<ReelsViewProps> = ({ posts, currentUsername, following, onToggleFollow, onOpenUser, onLike, onExplore, onSharePost }) => {
  const reelPosts = posts.filter((post) => Boolean(post.isReel || post.videoUrl || post.videoKey));
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(true);
  const reelContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = reelContainerRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          video.muted = muted;
          void video.play().catch(() => {});
        } else {
          video.pause();
        }
      });
    }, { root, threshold: 0.65 });
    const attachVideos = () => {
      root.querySelectorAll("video").forEach((video) => {
        if (video.dataset.reelObserved) return;
        video.dataset.reelObserved = "true";
        observer.observe(video);
      });
    };
    attachVideos();
    const mutations = new MutationObserver(attachVideos);
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      mutations.disconnect();
      observer.disconnect();
    };
  }, [reelPosts.length, muted]);

  const toggleLike = (post: Post) => {
    const wasLiked = liked[post.id] ?? post.liked;
    const nextLiked = !wasLiked;
    setLiked((previous) => ({ ...previous, [post.id]: nextLiked }));
    if (post.user !== currentUsername) onLike(post.user, post.id, nextLiked);
  };

  return (
    <div ref={reelContainerRef} className="reels-screen fixed inset-x-0 top-0 bottom-[58px] z-30 flex flex-col overflow-y-scroll overflow-x-hidden bg-black text-white snap-y snap-mandatory">
      <header className="reels-topbar sticky top-0 z-20 -mb-14 flex h-14 items-center justify-between px-4">
        <h1 className="text-xl font-bold tracking-tight">Reels</h1>
        <button type="button" onClick={onExplore} aria-label="Explore" className="flex h-10 w-10 items-center justify-center rounded-full text-white">
          <Search className="h-6 w-6" strokeWidth={1.8} />
        </button>
      </header>
      {reelPosts.length === 0 ? (
        <div className="flex min-h-[72vh] flex-col items-center justify-center px-8 text-center">
          <Video className="mb-4 h-12 w-12 text-white/60" strokeWidth={1.3} />
          <h2 className="text-lg font-semibold">No Reels yet</h2>
          <p className="mt-2 max-w-xs text-sm text-white/55">Video posts shared on My Social will appear here.</p>
          <button type="button" onClick={onExplore} className="mt-5 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Explore posts</button>
        </div>
      ) : reelPosts.map((post) => {
        const isLiked = liked[post.id] ?? post.liked;
        const likeCount = post.likes + (isLiked === post.liked ? 0 : isLiked ? 1 : -1);
        const isFollowing = following.includes(post.user);
        return (
          <section key={post.id} className="reel-slide relative h-[calc(100dvh-58px)] min-h-[420px] w-full snap-start overflow-hidden bg-[#080808]">
            {(post.videoUrl || post.videoKey) ? (
              <StoredVideo videoKey={post.videoKey} videoUrl={post.videoUrl} poster={post.image} muted={muted} loop playsInline preload="metadata" className="absolute inset-0 h-full w-full object-contain" />
            ) : (
              <img src={post.image} alt={post.caption} className="absolute inset-0 h-full w-full object-cover" />
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />
            <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Turn sound on" : "Mute sound"} className="absolute right-4 top-16 z-30 rounded-full border border-white/15 bg-black/45 px-3 py-2 text-xs text-white shadow-lg backdrop-blur-md">
              {muted ? "Sound off" : "Sound on"}
            </button>
            <div className="absolute bottom-8 left-4 right-[76px] z-10 text-white">
              <div className="mb-3 flex items-center gap-2">
                <button type="button" onClick={() => onOpenUser(post.user)} className="flex items-center gap-2 text-left">
                  <img src={post.avatar} alt="" className="h-9 w-9 rounded-full border border-white/60 object-cover" />
                  <span className="text-sm font-semibold drop-shadow">{post.user}</span>
                </button>
                {post.user !== currentUsername && (
                  <button type="button" onClick={() => onToggleFollow(post.user)} className={`ml-1 rounded-full border px-3 py-1 text-[11px] font-semibold ${isFollowing ? "border-white/45 text-white/85" : "border-white text-white"}`}>
                    {isFollowing ? "Following" : "Follow"}
                  </button>
                )}
              </div>
              {post.caption && <p className="max-w-full whitespace-pre-wrap text-sm leading-5 drop-shadow">{post.caption}</p>}
              {post.location && <p className="mt-2 text-xs text-white/75">{post.location}</p>}
            </div>
            <div className="absolute bottom-10 right-3 z-10 flex flex-col items-center gap-5 text-white">
              <button type="button" onClick={() => toggleLike(post)} aria-label={isLiked ? "Unlike reel" : "Like reel"} aria-pressed={isLiked} className="flex flex-col items-center gap-1">
                <Heart className={`h-7 w-7 ${isLiked ? "fill-[#ed4956] text-[#ed4956]" : "text-white"}`} strokeWidth={1.8} />
                <span className="text-[11px] font-semibold">{likeCount.toLocaleString()}</span>
              </button>
              <button type="button" onClick={() => onOpenUser(post.user)} aria-label="Open creator profile" className="flex flex-col items-center gap-1">
                <MessageCircle className="h-[23px] w-[23px]" strokeWidth={1.6} />
                <span className="text-[10px]">Profile</span>
              </button>
              <button type="button" onClick={() => onSharePost(post)} aria-label="Share reel in direct message" className="flex flex-col items-center gap-1">
                <Send className="h-[22px] w-[22px]" strokeWidth={1.6} />
                <span className="text-[10px]">Share</span>
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
};

// 7. Navigation Bar (bottom, minimal icon-only dock)
interface NavBarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenCreate: () => void;
  unreadNotifications: number;
}

const NAV_ITEMS: { key: string; label: string; icon: React.ElementType }[] = [
  { key: "home", label: "Home", icon: Home },
  { key: "search", label: "Explore", icon: Search },
  { key: "create", label: "Create post", icon: Plus },
  { key: "reels", label: "Reels", icon: Video },
  { key: "profile", label: "Profile", icon: User },
];

const NavBar: React.FC<NavBarProps> = ({ activeTab, setActiveTab, onOpenCreate }) => (
  <div className="app-nav-dock fixed inset-x-0 bottom-0 z-40 flex justify-center px-5 pb-[calc(env(safe-area-inset-bottom)+6px)] pointer-events-none">
    <nav aria-label="Main navigation" className="w-full max-w-[430px] pointer-events-auto rounded-full border border-[#ececec] bg-white shadow-[0_12px_36px_rgba(20,20,20,.10)]">
      <ul className="mx-auto flex h-[62px] items-center justify-around px-3">
        {NAV_ITEMS.map((item) => {
          const isCreate = item.key === "create";
          const isActive = activeTab === item.key || (item.key === "profile" && activeTab === "settings");
          const Icon = item.icon;
          return (
            <li key={item.key} className="flex h-full flex-1 items-center justify-center">
              <button type="button" onClick={isCreate ? onOpenCreate : () => setActiveTab(item.key)} aria-label={item.label} aria-current={!isCreate && isActive ? "page" : undefined}
                className={isCreate
                  ? "relative flex h-[48px] w-[48px] items-center justify-center rounded-full bg-[#08090c] text-white shadow-[0_0_0_2px_#f4dfaa,0_0_14px_rgba(206,161,75,.28)] transition-transform active:scale-90"
                  : "relative flex h-11 w-11 items-center justify-center rounded-full text-[#17191d] transition-transform active:scale-90"}>
                <Icon className={isCreate ? "h-[23px] w-[23px]" : "h-[22px] w-[22px]"} strokeWidth={isCreate ? 2 : 1.8} aria-hidden="true" />
                {item.key === "profile" && isActive && <span className="absolute -bottom-1 h-2.5 w-2.5 rounded-full bg-[#d6a53f]" />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  </div>
);

// 7. Views

type ActivityNotification = {
  id: string;
  recipient_id: string;
  actor_id: string;
  actor_username: string;
  actor_display_name: string;
  actor_avatar_url: string;
  type: "like" | "follow" | "follow_request" | "follow_accepted";
  post_ref: string | null;
  created_at: string;
  read_at: string | null;
  post_media_url?: string;
  request_decision?: "accepted" | "declined";
};

type NotificationFilter = "all" | "likes" | "follows" | "requests" | "mentions";

// Share the same in-flight notification request between login preloading and the Notifications screen.
const notificationFetchCache = new Map<string, { expiresAt: number; promise: Promise<ActivityNotification[]> }>();
const invalidateNotificationFetch = (userId: string) => notificationFetchCache.delete(userId);
const fetchNotificationRows = (userId: string, force = false): Promise<ActivityNotification[]> => {
  const cached = notificationFetchCache.get(userId);
  if (!force && cached && cached.expiresAt > Date.now()) return cached.promise;
  const promise = (async () => {
    const { data, error } = await supabase.from("notifications")
      .select("id,recipient_id,actor_id,actor_username,actor_display_name,actor_avatar_url,type,post_ref,created_at,read_at")
      .eq("recipient_id", userId).order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return (data || []) as ActivityNotification[];
  })();
  notificationFetchCache.set(userId, { expiresAt: Date.now() + 30000, promise });
  void promise.catch(() => {
    if (notificationFetchCache.get(userId)?.promise === promise) notificationFetchCache.delete(userId);
  });
  return promise;
};

const NotificationsView: React.FC<{
  userId: string;
  onBack: () => void;
  onOpenUser: (username: string) => void;
  onUnreadChange: (count: number) => void;
}> = ({ userId, onBack, onOpenUser, onUnreadChange }) => {
  const [items, setItems] = useState<ActivityNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busyRequest, setBusyRequest] = useState<string | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const enablePushNotifications = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    setPushStatus("");
    try {
      const vapidPublicKey = process.env.VITE_WEB_PUSH_PUBLIC_KEY || "";
      if (!vapidPublicKey) throw new Error("Push configuration is missing. Check the VAPID public key in GitHub Actions Variables.");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        throw new Error("This browser does not support web push. Install My Social as a PWA and try again.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") throw new Error("Notification permission was not granted. Enable notifications in your browser settings.");
      const registration = await navigator.serviceWorker.ready;
      const decodeBase64Url = (value: string) => {
        const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
        const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
        return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
      };
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeBase64Url(vapidPublicKey),
      });
      const json = subscription.toJSON();
      const keys = json.keys;
      if (!json.endpoint || !keys?.p256dh || !keys?.auth) throw new Error("The browser returned an incomplete push subscription.");
      const { error: saveError } = await supabase.from("push_subscriptions").upsert({
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: navigator.userAgent,
      }, { onConflict: "endpoint" });
      if (saveError) throw saveError;
      setPushStatus("Push notifications are enabled on this device.");
    } catch (error) {
      console.error("Could not enable push notifications", error);
      setPushStatus(error instanceof Error ? error.message : "Could not enable push notifications. Please try again.");
    } finally {
      setPushBusy(false);
    }
  };


  const loadNotifications = async () => {
    try {
      const rows = await fetchNotificationRows(userId);
      setItems(rows.map(row => ({ ...row, post_media_url: undefined })));
      onUnreadChange(rows.filter(item => !item.read_at).length);
      setError("");
      setLoading(false);

      // Optional thumbnails load after the notification list is already visible.
      const postRefs = [...new Set(rows.filter(row => row.type === "like" && row.post_ref).slice(0, 12).map(row => row.post_ref as string))];
      if (postRefs.length) {
        const { data: posts, error: mediaError } = await supabase.from("posts").select("id,media_url").in("id", postRefs);
        if (!mediaError && posts?.length) {
          const mediaByPost = Object.fromEntries(posts.map(post => [String(post.id), post.media_url]));
          setItems(current => current.map(item => ({ ...item, post_media_url: item.post_ref ? mediaByPost[item.post_ref] : undefined })));
        }
      }
    } catch (loadError) {
      console.error("Could not preload notifications", loadError);
      setError("Notifications couldn't be loaded. Check your connection and try again.");
      setLoading(false);
    }
  };

  useEffect(() => {
    let alive = true;

    void loadNotifications();

    const channel = supabase.channel(`notifications-${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `recipient_id=eq.${userId}`,
      }, (payload) => {
        if (!alive) return;
        invalidateNotificationFetch(userId);
        if (payload.eventType === "INSERT") {
          const incoming = payload.new as ActivityNotification;
          setItems(current => [incoming, ...current.filter(item => item.id !== incoming.id)].slice(0, 100));
        } else if (payload.eventType === "UPDATE") {
          const updated = payload.new as ActivityNotification;
          setItems(current => current.map(item => item.id === updated.id ? { ...item, ...updated } : item));
        } else if (payload.eventType === "DELETE") {
          const removedId = (payload.old as { id?: string }).id;
          if (removedId) setItems(current => current.filter(item => item.id !== removedId));
        }
      })
      .subscribe();

    return () => {
      alive = false;
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  const markRead = async (item: ActivityNotification) => {
    if (item.read_at) return;
    const now = new Date().toISOString();
    setItems(prev => prev.map(row => row.id === item.id ? { ...row, read_at: now } : row));
    onUnreadChange(Math.max(0, items.filter(row => !row.read_at && row.id !== item.id).length));
    const { error: updateError } = await supabase.from("notifications").update({ read_at: now }).eq("id", item.id).eq("recipient_id", userId);
    if (updateError) {
      setError("Couldn't save the notification's read status.");
      void loadNotifications();
    }
  };

  const markAllRead = async () => {
    const now = new Date().toISOString();
    setItems(prev => prev.map(row => ({ ...row, read_at: row.read_at || now })));
    onUnreadChange(0);
    const { error: updateError } = await supabase.from("notifications").update({ read_at: now }).eq("recipient_id", userId).is("read_at", null);
    if (updateError) {
      setError("Couldn't mark notifications as read.");
      void loadNotifications();
    }
  };

  const respondToRequest = async (item: ActivityNotification, accept: boolean) => {
    if (busyRequest) return;
    setBusyRequest(item.id);
    const { error: actionError } = await supabase.rpc("respond_follow_request", {
      requester: item.actor_id,
      accept_request: accept,
    });
    if (actionError) {
      setError("The request couldn't be completed. Please try again.");
      setBusyRequest(null);
      return;
    }
    const now = new Date().toISOString();
    setItems(prev => prev.map(row => row.id === item.id ? { ...row, read_at: now, request_decision: accept ? "accepted" : "declined" } : row));
    onUnreadChange(items.filter(row => !row.read_at && row.id !== item.id).length);
    setBusyRequest(null);
  };

  const filteredItems = items.filter(item => {
    if (unreadOnly && item.read_at) return false;
    if (filter === "likes") return item.type === "like";
    if (filter === "follows") return item.type === "follow" || item.type === "follow_accepted";
    if (filter === "requests") return item.type === "follow_request";
    if (filter === "mentions") return false;
    return true;
  });
  const todayKey = new Date().toDateString();
  const yesterdayKey = new Date(Date.now() - 86400000).toDateString();
  const todayItems = filteredItems.filter(item => new Date(item.created_at).toDateString() === todayKey);
  const yesterdayItems = filteredItems.filter(item => new Date(item.created_at).toDateString() === yesterdayKey);
  const olderItems = filteredItems.filter(item => {
    const key = new Date(item.created_at).toDateString();
    return key !== todayKey && key !== yesterdayKey;
  });
  const unreadCount = items.filter(item => !item.read_at).length;
  const counts = {
    all: items.length,
    likes: items.filter(item => item.type === "like").length,
    follows: items.filter(item => item.type === "follow" || item.type === "follow_accepted").length,
    requests: items.filter(item => item.type === "follow_request").length,
    mentions: 0,
  };

  const timeLabel = (value: string) => {
    const date = new Date(value);
    const sameDay = date.toDateString() === todayKey;
    return sameDay
      ? date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
      : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  const messageFor = (item: ActivityNotification) => {
    const actor = item.actor_display_name || (item.actor_username ? `@${item.actor_username}` : "Someone");
    if (item.type === "like") return <><strong>{actor}</strong> liked your post.</>;
    if (item.type === "follow") return <><strong>{actor}</strong> started following you.</>;
    if (item.type === "follow_request") return <><strong>{actor}</strong> sent you a follow request.</>;
    return <><strong>{actor}</strong> accepted your follow request.</>;
  };
  const badgeFor = (item: ActivityNotification) => {
    if (item.type === "like") return <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#ff5268] text-white"><Heart className="h-3.5 w-3.5 fill-white" /></span>;
    if (item.type === "follow_request") return <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#d9a441] text-white"><Clock3 className="h-3.5 w-3.5" /></span>;
    return <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#3198e8] text-white"><UserPlus className="h-3.5 w-3.5" /></span>;
  };

  const renderItem = (item: ActivityNotification) => (
    <div key={item.id} className={`flex items-center gap-3 rounded-[22px] px-3 py-3.5 transition-colors ${item.type === "follow_request" ? "bg-[#f4f5f7]" : "bg-white"} ${!item.read_at ? "ring-1 ring-[#e6bd68]/25" : ""}`}>
      <button type="button" onClick={() => { void markRead(item); if (item.actor_username) onOpenUser(item.actor_username); }} aria-label="Open profile" className="relative h-[58px] w-[58px] shrink-0 overflow-visible rounded-full">
        <span className="block h-full w-full overflow-hidden rounded-full bg-[#f0f1f3]">
          {item.actor_avatar_url ? <img src={item.actor_avatar_url} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center text-lg font-semibold text-[#858b96]">{(item.actor_username || "?").slice(0,1).toUpperCase()}</span>}
        </span>
        <span className="absolute -bottom-1 -right-1">{badgeFor(item)}</span>
      </button>
      <button type="button" onClick={() => { void markRead(item); if (item.actor_username) onOpenUser(item.actor_username); }} className="min-w-0 flex-1 text-left">
        <p className="text-[14px] leading-[1.45] text-[#191b20]">{messageFor(item)}</p>
        <p className="mt-1 text-[12px] text-[#7c8491]">{timeLabel(item.created_at)}</p>
        {item.type === "follow_request" && <p className="mt-1 text-[12px] text-[#737b88]">{item.request_decision === "accepted" ? "Request accepted" : item.request_decision === "declined" ? "Request declined" : item.read_at ? "Request reviewed" : "Would you like to accept this request?"}</p>}
      </button>
      {item.type === "follow_request" && !item.read_at ? (
        <div className="flex shrink-0 flex-col gap-1.5">
          <button type="button" disabled={busyRequest === item.id} onClick={() => void respondToRequest(item, true)} className="rounded-full bg-[#111318] px-3.5 py-2 text-[11px] font-semibold text-white disabled:opacity-50">Accept</button>
          <button type="button" disabled={busyRequest === item.id} onClick={() => void respondToRequest(item, false)} className="rounded-full border border-[#cbd0d8] bg-white px-3.5 py-2 text-[11px] font-medium text-[#22252b] disabled:opacity-50">Decline</button>
        </div>
      ) : item.post_media_url ? (
        <button type="button" onClick={() => { void markRead(item); }} aria-label="Related post" className="h-[54px] w-[54px] shrink-0 overflow-hidden rounded-xl bg-[#f0f1f3]">
          <img src={item.post_media_url} alt="" className="h-full w-full object-cover" />
        </button>
      ) : (
        <div className="flex w-5 shrink-0 items-center justify-center text-[#8b929d]"><ChevronLeft className="h-5 w-5" /></div>
      )}
      {!item.read_at && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#c58b1b]" />}
    </div>
  );

  const filterTabs: { key: NotificationFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "likes", label: "Likes" },
    { key: "follows", label: "Follows" },
    { key: "requests", label: "Requests" },
    { key: "mentions", label: "Mentions" },
  ];

  return (
    <div className="notifications-premium min-h-screen bg-[#090909] pb-32 pt-[max(12px,env(safe-area-inset-top))] text-[#f4f1e9]">
      <style>{`
        .notifications-premium { background:radial-gradient(ellipse at 50% -12%,rgba(212,185,140,.12),transparent 38%),#090909 !important; color:#f4f1e9 !important; }
        .notifications-premium header { background:rgba(12,12,12,.94) !important; border-color:rgba(255,255,255,.09) !important; box-shadow:0 12px 35px rgba(0,0,0,.24); }
        .notifications-premium header h1,.notifications-premium main h2 { color:#f5f1e8 !important; }
        .notifications-premium header p,.notifications-premium main .text-\\[\\#737b88\\],.notifications-premium main .text-\\[\\#858c98\\] { color:#9a968d !important; }
        .notifications-premium header button[aria-label="Back"],.notifications-premium header button[aria-label="Filter unread notifications"] { background:#1b1a17 !important; color:#dfc79e !important; border:1px solid rgba(212,185,140,.16); }
        .notifications-premium header button[aria-label="Enable phone notifications"],.notifications-premium header button:not([aria-label]) { border-color:rgba(212,185,140,.25) !important; }
        .notifications-premium header button[aria-label="Enable phone notifications"] { background:linear-gradient(110deg,#e6d1a9,#c4a574) !important; color:#211a10 !important; }
        .notifications-premium header .bg-\\[\\#f3f4f6\\] { background:#171614 !important; }
        .notifications-premium header button[aria-pressed="false"] { color:#c6c0b5 !important; }
        .notifications-premium header button[aria-pressed="true"] { background:linear-gradient(110deg,#e6d1a9,#c4a574) !important; color:#211a10 !important; }
        .notifications-premium header button span { background:rgba(255,255,255,.09) !important; color:inherit !important; }
        .notifications-premium main > div > div.flex.items-center { border-color:rgba(255,255,255,.08) !important; }
        .notifications-premium main .rounded-\\[22px\\] { background:linear-gradient(115deg,#191816,#131311) !important; border:1px solid rgba(255,255,255,.075); box-shadow:0 5px 18px rgba(0,0,0,.13); }
        .notifications-premium main .text-\\[\\#191b20\\] { color:#eeeae2 !important; }
        .notifications-premium main .text-\\[\\#7c8491\\],.notifications-premium main .text-\\[\\#737b88\\] { color:#969188 !important; }
        .notifications-premium main .bg-\\[\\#f4f5f7\\],.notifications-premium main .bg-white { background:#211f1b !important; }
        .notifications-premium main .border-\\[\\#cbd0d8\\] { border-color:#514a3e !important; color:#e9e2d5 !important; }
        .notifications-premium main .bg-\\[\\#111318\\] { background:linear-gradient(110deg,#e6d1a9,#c4a574) !important; color:#211a10 !important; }
        .notifications-premium main .bg-\\[\\#f7f8fa\\] { background:#171614 !important; border:1px solid rgba(255,255,255,.07); }
        .notifications-premium main .text-\\[\\#242830\\] { color:#eeeae2 !important; }
        .notifications-premium main .border-\\[\\#edf0f3\\] { border-color:rgba(255,255,255,.09) !important; }

        /* Editorial notification center */
        .notifications-premium { position:relative; isolation:isolate; }
        .notifications-premium header { padding-left:max(18px,env(safe-area-inset-left)); padding-right:max(18px,env(safe-area-inset-right)); }
        .notifications-premium header h1 { font-size:clamp(25px,4vw,32px); letter-spacing:-.045em; font-weight:650; }
        .notifications-premium main { max-width:760px; margin-left:auto; margin-right:auto; }
        .notifications-premium main .rounded-\\[22px\\] { border-radius:20px !important; padding:15px !important; transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease; }
        .notifications-premium main .rounded-\\[22px\\]:hover { transform:translateY(-1px); border-color:rgba(212,185,140,.24) !important; box-shadow:0 12px 30px rgba(0,0,0,.2); }
        .notifications-premium main button:focus-visible { outline:2px solid #d4b98c; outline-offset:3px; }
        .notifications-premium main [role="tablist"] { padding:4px; border:1px solid rgba(212,185,140,.13); border-radius:999px; background:rgba(255,255,255,.035); }
        .notifications-premium main img { border:1px solid rgba(212,185,140,.18); }
        @media(max-width:640px) {
          .notifications-premium main { padding-left:14px; padding-right:14px; }
          .notifications-premium main .rounded-\\[22px\\] { padding:12px !important; }
        }
        @media(prefers-reduced-motion:reduce) {
          .notifications-premium *, .notifications-premium *:before, .notifications-premium *:after { transition-duration:.01ms !important; animation-duration:.01ms !important; }
        }
      `}</style>
      <header className="sticky top-0 z-20 border-b border-[#f0f1f3] bg-white/95 px-4 pb-4 pt-3 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onBack} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f4f5f7] text-[#191b20]"><ArrowLeft className="h-5 w-5" /></button>
          <div className="text-center">
            <h1 className="text-[22px] font-bold tracking-tight text-[#111318]">Notifications</h1>
            <p className="mt-0.5 text-[12px] text-[#737b88]">All your activity in one place</p>
          </div>
          <button type="button" onClick={() => setUnreadOnly(value => !value)} aria-label="Filter unread notifications" aria-pressed={unreadOnly} className={`flex h-11 w-11 items-center justify-center rounded-full ${unreadOnly ? "bg-[#111318] text-white" : "bg-[#f4f5f7] text-[#191b20]"}`}>
            <SlidersHorizontal className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4">
          <button type="button" onClick={() => void enablePushNotifications()} disabled={pushBusy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#e8dfcc] bg-[#fbf8f1] px-4 py-3 text-[13px] font-semibold text-[#78551b] disabled:opacity-60">
            <Bell className="h-4 w-4" /> {pushBusy ? "Enabling notifications…" : "Enable phone notifications"}
          </button>
          {pushStatus && <p role="status" className="mt-2 px-1 text-[12px] leading-5 text-[#737b88]">{pushStatus}</p>}
        </div>
        <div className="mt-5 flex gap-1.5 overflow-x-auto rounded-full bg-[#f3f4f6] p-1.5 [scrollbar-width:none]">
          {filterTabs.map(tab => (
            <button key={tab.key} type="button" onClick={() => setFilter(tab.key)} aria-pressed={filter === tab.key}
              className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2.5 text-[12px] font-semibold transition ${filter === tab.key ? "bg-[#111318] text-white shadow-sm" : "text-[#343943]"}`}>
              {tab.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${filter === tab.key ? "bg-[#f2d18a] text-[#292016]" : "bg-white text-[#737b88]"}`}>{counts[tab.key]}</span>
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-[760px] px-4">
        {error && <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-[12px] text-red-600">{error}</p>}
        <div className="flex items-center justify-between pb-2 pt-6">
          <h2 className="text-[18px] font-bold text-[#17191d]">Today</h2>
          {unreadCount > 0 && <button type="button" onClick={() => void markAllRead()} className="flex items-center gap-1.5 text-[12px] font-medium text-[#a66d08]"><CheckCheck className="h-4 w-4" /> Mark all as read</button>}
        </div>
        {loading ? <div className="py-16 text-center text-sm text-[#8a909a]">Loading notifications…</div> :
          filteredItems.length === 0 ? <div className="rounded-[26px] bg-[#f7f8fa] px-6 py-12 text-center"><div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#a0a6b0] shadow-sm"><Bell className="h-6 w-6" /></div><h3 className="text-[15px] font-semibold text-[#242830]">No notifications yet</h3><p className="mt-1.5 text-[12px] leading-5 text-[#858c98]">{filter === "mentions" ? "Mentions aren't supported yet." : unreadOnly ? "There are no unread notifications." : "When someone interacts with your account, you'll see it here."}</p></div> :
          <>
            {todayItems.length > 0 && <div className="space-y-1">{todayItems.map(renderItem)}</div>}
            {yesterdayItems.length > 0 && <><div className="flex items-center justify-between border-t border-[#edf0f3] pb-2 pt-6"><h2 className="text-[18px] font-bold text-[#17191d]">Yesterday</h2><span className="text-[12px] text-[#a66d08]">{yesterdayItems.length} notifications</span></div><div className="space-y-1">{yesterdayItems.map(renderItem)}</div></>}
            {olderItems.length > 0 && <><div className="flex items-center justify-between border-t border-[#edf0f3] pb-2 pt-6"><h2 className="text-[18px] font-bold text-[#17191d]">Earlier</h2><span className="text-[12px] text-[#a66d08]">{olderItems.length} notifications</span></div><div className="space-y-1">{olderItems.map(renderItem)}</div></>}
          </>
        }
      </main>
    </div>
  );
};


interface HomeViewProps {
  stories: Story[];
  onAddStory: (img: string, videoFile?: File) => void;
  posts: Post[];
  savedPostIds: Array<number | string>;
  onToggleSave: (id: number | string) => void;
  following: string[];
  onToggleFollow: (username: string) => void;
  currentUsername: string;
  onDeletePost: (id: number | string) => void;
  onDeleteStory: (id: number | string) => void;
  onOpenUser: (username: string) => void;
  onStoryReply: (username: string, text: string) => void;
  likedStoryIds: string[];
  onToggleStoryLike: (storyId: string) => void;
  onViewStory: (story: Story) => void;
  onLike: (username: string, postId: number | string, liked: boolean) => void;
  onSharePost: (post: Post) => void;
  onOpenNotifications: () => void;
  onOpenInbox: () => void;
  unreadNotifications: number;
  unreadMessages: number;
}

const HomeView: React.FC<HomeViewProps> = ({ stories, onAddStory, posts, savedPostIds, onToggleSave, following, onToggleFollow, currentUsername, onDeletePost, onDeleteStory, onOpenUser, onStoryReply, likedStoryIds, onToggleStoryLike, onViewStory, onLike, onSharePost, onOpenNotifications, onOpenInbox, unreadNotifications, unreadMessages }) => {
    const [viewingStoryIndex, setViewingStoryIndex] = useState<number | null>(null);
    const displayStories = following.length >= 10 ? stories : [...stories, ...DEFAULT_DEMO_STORIES];
    // Keep starter/demo posts visible until ten real, accepted follows are established.
    const feedPosts = following.length >= 10 ? posts : [...posts, ...DEFAULT_DEMO_POSTS];

    return (
        <div className="home-screen pb-32 pt-2">
            <div className="home-top px-4 pb-2">
              <div className="flex items-center justify-between">
                <div className="group flex items-center" aria-label="My Social">
                  <h1 className="flex items-baseline gap-[6px] font-display text-[25px] font-semibold uppercase leading-none tracking-[.105em] sm:text-[27px]">
                    <span className="text-[#f3f0e9]">MY</span>
                    <span className="relative text-[#d4b98c] after:absolute after:-bottom-[5px] after:left-0 after:h-px after:w-[68%] after:bg-gradient-to-r after:from-[#d4b98c] after:to-transparent">SOCIAL</span>
                  </h1>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={onOpenInbox} aria-label="Direct messages" className="relative flex h-10 w-10 items-center justify-center rounded-full text-zinc-200 transition active:scale-95">
                    <Send className="h-[21px] w-[21px]" strokeWidth={1.7} aria-hidden="true" />
                    {unreadMessages > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-[#ed4956] ring-2 ring-[#090909]" aria-label={`${unreadMessages} unread messages`} />}
                  </button>
                  <button type="button" onClick={onOpenNotifications} aria-label="Notifications" className="relative flex h-10 w-10 items-center justify-center rounded-full text-zinc-200 transition active:scale-95">
                    <Bell className="h-[21px] w-[21px]" strokeWidth={1.7} aria-hidden="true" />
                    {unreadNotifications > 0 && <span className="absolute right-1 top-1 flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[#d4b98c] px-1 text-[9px] font-bold text-[#100e0b]">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
                  </button>
                </div>
              </div>

            </div>
            
            <StoriesRail 
                stories={displayStories} 
                onAddStory={onAddStory}
                onStoryClick={(index) => setViewingStoryIndex(index)}
            />
            
            <div className="mx-4 my-3 h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent" />
            
            <div className="mt-4">
                {feedPosts.length === 0 ? (
                  <div className="mx-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-5 py-12 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.06] text-zinc-300">
                      <span className="text-xl leading-none" aria-hidden="true">👥</span>
                    </div>
                    <p className="text-sm font-semibold text-white">Your circle is quiet</p>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-500">Follow people to see their new posts here.</p>
                    <button type="button" onClick={() => setFeedMode("for-you")} className="mt-4 rounded-full border border-white/15 px-4 py-2 text-[11px] font-semibold text-zinc-200 transition hover:border-gold/50 hover:text-gold">Explore all posts</button>
                  </div>
                ) : feedPosts.map(post => (
                    <PostCard 
                        key={post.id} 
                        post={post} 
                        isSaved={savedPostIds.includes(post.id)}
                        onToggleSave={() => onToggleSave(post.id)}
                        isOwn={post.user === currentUsername}
                        isFollowing={following.includes(post.user)}
                        onToggleFollow={() => onToggleFollow(post.user)}
                        onDelete={onDeletePost}
                        onOpenUser={onOpenUser}
                        onLike={onLike}
                        onSharePost={onSharePost}
                    />
                ))}
            </div>

            <AnimatePresence>
                {viewingStoryIndex !== null && (
                    <StoryViewer 
                        stories={displayStories} 
                        startIndex={viewingStoryIndex} 
                        onClose={() => setViewingStoryIndex(null)}
                        onDelete={onDeleteStory}
                        onReply={onStoryReply}
                        onViewStory={onViewStory}
                        likedStoryIds={likedStoryIds}
                        onToggleStoryLike={onToggleStoryLike}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};

type ConnectionPerson = { id: string; username: string; display_name: string | null; avatar_url: string | null };

const ConnectionsModal: React.FC<{
  profileId: string;
  initialTab: "followers" | "following";
  following: string[];
  currentUsername: string;
  onToggleFollow: (username: string) => void;
  onClose: () => void;
}> = ({ profileId, initialTab, following, currentUsername, onToggleFollow, onClose }) => {
  const [activeTab, setActiveTab] = useState<"followers" | "following">(initialTab);
  const [people, setPeople] = useState<ConnectionPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError("");
      const relationColumn = activeTab === "followers" ? "follower_id" : "following_id";
      const filterColumn = activeTab === "followers" ? "following_id" : "follower_id";
      const { data: relations, error: relationError } = await supabase
        .from("follows")
        .select(relationColumn)
        .eq(filterColumn, profileId);
      if (relationError) {
        if (!cancelled) { setError("Could not load connections. Please try again."); setLoading(false); }
        console.error("Could not load profile connections", relationError);
        return;
      }
      const ids = [...new Set((relations || []).map((row: Record<string, string>) => row[relationColumn]).filter(Boolean))];
      if (!ids.length) {
        if (!cancelled) { setPeople([]); setLoading(false); }
        return;
      }
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url")
        .in("id", ids);
      if (profileError) {
        if (!cancelled) { setError("Could not load profile details. Please try again."); setLoading(false); }
        console.error("Could not resolve connection profiles", profileError);
        return;
      }
      if (!cancelled) {
        const byId = new Map((profiles || []).map((person: ConnectionPerson) => [person.id, person]));
        setPeople(ids.map(id => byId.get(id)).filter((person): person is ConnectionPerson => Boolean(person)));
        setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [profileId, activeTab]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <motion.section
        initial={{ y: 28, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 28, opacity: 0 }}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-white/10 bg-[#11110f] shadow-2xl sm:rounded-[28px]"
        role="dialog" aria-modal="true" aria-label="Connections"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#cbb58e]">Community</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Connections</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close connections" className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-zinc-300 transition hover:bg-white/10">✕</button>
        </div>
        <div className="grid grid-cols-2 gap-1 border-b border-white/[0.08] p-2">
          {(["followers", "following"] as const).map(tab => (
            <button key={tab} type="button" onClick={() => setActiveTab(tab)} className={`rounded-xl py-3 text-xs font-semibold capitalize tracking-wide transition ${activeTab === tab ? "bg-white/[0.10] text-white shadow-inner" : "text-zinc-500 hover:text-zinc-200"}`}>
              {tab}
            </button>
          ))}
        </div>
        <div className="min-h-[220px] flex-1 overflow-y-auto px-4 py-3">
          {loading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-zinc-400"><span className="h-4 w-4 animate-spin rounded-full border-2 border-[#cbb58e] border-t-transparent" />Loading connections…</div>
          ) : error ? (
            <p className="py-16 text-center text-sm text-rose-300">{error}</p>
          ) : people.length === 0 ? (
            <div className="py-16 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-xl text-[#cbb58e]">✧</div><p className="text-sm font-medium text-white">No {activeTab} yet</p><p className="mt-1 text-xs text-zinc-500">Your connections will appear here.</p></div>
          ) : (
            <div className="space-y-1">
              {people.map(person => {
                const isSelf = person.username === currentUsername;
                const isFollowing = following.includes(person.username);
                return (
                  <div key={person.id} className="flex items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-white/[0.04]">
                    {person.avatar_url ? <img src={person.avatar_url} alt="" className="h-11 w-11 rounded-full border border-white/10 object-cover" /> : <div className="flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-sm font-semibold text-[#cbb58e]">{(person.display_name || person.username || "?").slice(0,1).toUpperCase()}</div>}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{person.display_name || person.username}</p>
                      <p className="truncate text-xs text-zinc-500">@{person.username}</p>
                    </div>
                    {!isSelf && <button type="button" onClick={() => onToggleFollow(person.username)} className={`rounded-full px-4 py-2 text-[11px] font-semibold transition ${isFollowing ? "border border-white/15 bg-white/[0.04] text-zinc-300" : "bg-[#d5bd96] text-[#17130d] hover:bg-[#e3cfaa]"}`}>{isFollowing ? "Following" : "Follow"}</button>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </motion.section>
    </motion.div>
  );
};

interface ProfileViewProps {
    profile: UserProfile;
    onEditProfile: () => void;
    onOpenSettings: () => void;
    posts?: Post[];
    onCreatePost?: () => void;
    following?: string[];
    userId?: string;
    onToggleFollow?: (username: string) => void;
}

const ProfileView: React.FC<ProfileViewProps> = ({ profile, onEditProfile, onOpenSettings, posts, onCreatePost, following = [], userId = "", onToggleFollow = () => {} }) => {
  const [shareStatus, setShareStatus] = useState<"idle" | "copied">("idle");
  const [connectionsTab, setConnectionsTab] = useState<"followers" | "following" | null>(null);
  const [followerCount, setFollowerCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(following.length);
  const [profileTab, setProfileTab] = useState<"posts" | "reels" | "tagged">("posts");
  useEffect(() => { setFollowingCount(following.length); }, [following]);
  useEffect(() => {
    if (!userId) { setFollowerCount(0); return; }
    let cancelled = false;
    const load = async () => {
      const { count, error } = await supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("following_id", userId);
      if (error) { console.error("Could not load follower count", error); return; }
      if (!cancelled) setFollowerCount(count ?? 0);
    };
    void load();
    return () => { cancelled = true; };
  }, [userId]);
  const myPosts = (posts ?? []).filter(p => p.user === profile.username && p.image);
  const myReels = myPosts.filter(p => p.isReel || p.videoUrl || p.videoKey);
  const visiblePosts = profileTab === "posts" ? myPosts.filter(p => !p.isReel && !p.videoUrl && !p.videoKey) : profileTab === "reels" ? myReels : [];
  const handleShare = async () => {
    const link = window.location.origin + window.location.pathname + "?profile=" + encodeURIComponent(profile.username);
    try {
      if (navigator.share) await navigator.share({ title: profile.name, url: link });
      else { await navigator.clipboard.writeText(link); setShareStatus("copied"); window.setTimeout(() => setShareStatus("idle"), 2200); }
    } catch (e) { if ((e as Error)?.name !== "AbortError") console.error("Profile share unavailable", e); }
  };
  const actions = [
    { label: "Insights", icon: BarChart3, action: onOpenSettings },
    { label: "Edit profile", icon: Pencil, action: onEditProfile },
    { label: "Share profile", icon: Share2, action: () => void handleShare() },
    { label: "Settings", icon: Settings, action: onOpenSettings },
  ];
  return (
    <div className="profile-screen mx-auto max-w-3xl bg-[#070707] pb-36 text-white">
      <div className="px-5 pt-5 sm:px-8">
        <div className="relative mb-7 flex h-10 items-center justify-center">
          <div className="absolute left-0 flex items-center gap-1" aria-label="My Social">
            <span className="block h-7 w-3 -skew-x-[28deg] rounded-[2px] bg-gradient-to-b from-[#f2d58f] to-[#b58a3e]" />
            <span className="block h-7 w-3 -skew-x-[28deg] rounded-[2px] bg-gradient-to-b from-[#e5c276] to-[#8f682e]" />
          </div>
          <h1 className="font-display text-[22px] font-semibold tracking-wide">Profile</h1>
          <button type="button" onClick={onOpenSettings} aria-label="Profile settings" className="absolute right-0 flex h-10 w-10 items-center justify-center rounded-full text-[#d9b66d] transition hover:bg-white/[0.06] active:scale-95">
            <SlidersHorizontal size={23} strokeWidth={1.7} />
          </button>
        </div>
        <div className="grid grid-cols-[112px_1fr] items-center gap-5 sm:grid-cols-[150px_1fr] sm:gap-8">
          <div className="relative mx-auto h-[108px] w-[108px] rounded-full p-[3px] sm:h-[144px] sm:w-[144px]" style={{ background: "linear-gradient(135deg,#f4d58e,#a77b35 48%,#e9ca82)", boxShadow: "0 0 24px rgba(207,168,91,.14)" }}>
            <img src={profile.avatar} alt={profile.name} className="h-full w-full rounded-full border-[3px] border-[#090909] object-cover" />
            <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#080808] bg-[#d5b36c] text-black"><BadgeCheck size={19} fill="currentColor" /></span>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-display text-[25px] font-semibold tracking-wide sm:text-[30px]">{profile.name}</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#c9a45c]/70 px-2.5 py-1 text-[9px] font-semibold tracking-[0.13em] text-[#e2c47e]">✦ CREATOR</span>
            </div>
            <p className="mt-1 truncate text-sm text-zinc-400">@{profile.username}</p>
            <div className="mt-5 grid grid-cols-3 divide-x divide-white/[0.14] text-center">
              <div className="pr-2"><span className="block font-display text-[21px] font-semibold tabular-nums">{myPosts.length}</span><span className="mt-0.5 block text-[11px] text-zinc-400">Posts</span></div>
              <button type="button" onClick={() => setConnectionsTab("followers")} className="px-2 transition hover:text-[#e4c47e]" aria-label="View followers"><span className="block font-display text-[21px] font-semibold tabular-nums">{followerCount.toLocaleString()}</span><span className="mt-0.5 block text-[11px] text-zinc-400">Followers</span></button>
              <button type="button" onClick={() => setConnectionsTab("following")} className="pl-2 transition hover:text-[#e4c47e]" aria-label="View following"><span className="block font-display text-[21px] font-semibold tabular-nums">{followingCount.toLocaleString()}</span><span className="mt-0.5 block text-[11px] text-zinc-400">Following</span></button>
            </div>
          </div>
        </div>
        <div className="mt-6">
          {profile.bio ? <p className="max-w-xl whitespace-pre-wrap text-[14px] leading-[1.8] text-zinc-200">{profile.bio}</p> : <p className="text-sm text-zinc-500">Add a little about yourself.</p>}
          {profile.website && <a href={/^https?:\/\//i.test(profile.website) ? profile.website : "https://" + profile.website} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-[#d9b66d] underline-offset-4 hover:underline">{profile.website}</a>}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" onClick={onEditProfile} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#e5c47e] via-[#d5b36d] to-[#bd954f] text-[13px] font-semibold text-[#17130c] shadow-[0_5px_22px_rgba(199,160,86,.12)] transition hover:brightness-105 active:scale-[.99]"><Pencil size={17} /> Edit profile</button>
          <button type="button" onClick={() => void handleShare()} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/[0.17] bg-white/[0.015] text-[13px] font-medium text-white transition hover:border-[#c9a45c]/60 hover:text-[#e4c47e] active:scale-[.99]"><Share2 size={18} /> {shareStatus === "copied" ? "Link copied" : "Share"}</button>
        </div>
        <button type="button" onClick={onOpenSettings} className="mt-7 w-full rounded-[24px] border border-white/[0.14] bg-gradient-to-br from-[#171717] via-[#101010] to-[#15130f] p-4 text-left shadow-[inset_0_1px_0_rgba(255,255,255,.035)] transition hover:border-[#c9a45c]/40">
          <div className="mb-4 flex items-center justify-between"><span className="flex items-center gap-2 text-[15px] font-semibold"><BarChart3 size={19} className="text-[#d9b66d]" /> Your space</span><span className="flex items-center gap-1 text-[11px] text-zinc-400">Manage account <ChevronLeft size={15} /></span></div>
          <div className="grid grid-cols-3 divide-x divide-white/[0.12]">
            <div className="pr-2"><span className="block text-[10px] text-zinc-500">Published posts</span><strong className="mt-1 block font-display text-[22px] font-semibold tabular-nums">{myPosts.length}</strong><span className="mt-1 block text-[10px] text-[#d2b16c]">Your creations</span></div>
            <div className="px-3"><span className="block text-[10px] text-zinc-500">Followers</span><strong className="mt-1 block font-display text-[22px] font-semibold tabular-nums">{followerCount.toLocaleString()}</strong><span className="mt-1 block text-[10px] text-zinc-400">Your community</span></div>
            <div className="pl-3"><span className="block text-[10px] text-zinc-500">Following</span><strong className="mt-1 block font-display text-[22px] font-semibold tabular-nums">{followingCount.toLocaleString()}</strong><span className="mt-1 block text-[10px] text-zinc-400">Connections</span></div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3"><span className="text-[11px] text-zinc-400">A clear view of your profile activity</span><span className="text-[11px] font-medium text-[#d9b66d]">Open settings ↗</span></div>
        </button>
        <div className="mt-6 grid grid-cols-4 gap-2 pb-7">
          {actions.map(({ label, icon: Icon, action }) => <button key={label} type="button" onClick={action} className="group flex min-w-0 flex-col items-center gap-2 rounded-2xl py-2 text-center transition hover:bg-white/[0.04]"><span className="flex h-[58px] w-[58px] items-center justify-center rounded-full border border-white/[0.17] bg-white/[0.015] text-zinc-100 transition group-hover:border-[#c9a45c]/60 group-hover:text-[#e4c47e]"><Icon size={23} strokeWidth={1.55} /></span><span className="text-[10px] text-zinc-300">{label}</span></button>)}
        </div>
      </div>
      <div className="border-b border-t border-white/[0.09]">
        <div className="grid grid-cols-3">
          {([{ key: "posts", label: "Posts", icon: Grid3X3 }, { key: "reels", label: "Reels", icon: Clapperboard }, { key: "tagged", label: "Tagged", icon: UserSquare2 }] as const).map(({ key, label, icon: Icon }) => <button key={key} type="button" onClick={() => setProfileTab(key)} className={"relative flex h-14 items-center justify-center gap-2 text-[13px] font-medium transition " + (profileTab === key ? "text-white" : "text-zinc-500 hover:text-zinc-300")}><Icon size={16} strokeWidth={1.7} /> {label}{profileTab === key && <span className="absolute bottom-0 left-[10%] right-[10%] h-[2px] rounded-full bg-gradient-to-r from-[#b88b43] via-[#f0d28a] to-[#b88b43]" />}</button>)}
        </div>
      </div>
      {profileTab === "tagged" ? <div className="flex flex-col items-center px-6 py-20 text-center"><UserSquare2 size={30} className="text-zinc-600" /><p className="mt-3 font-display text-xl">Tagged posts</p><p className="mt-1 text-xs text-zinc-500">Posts you are tagged in will appear here.</p></div> : visiblePosts.length === 0 ? <div className="flex flex-col items-center px-6 py-20 text-center"><div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/[0.12] text-[#d4b36e]">{profileTab === "reels" ? <Clapperboard size={27} /> : <Grid3X3 size={27} />}</div><p className="mt-4 font-display text-xl">{profileTab === "reels" ? "No reels yet" : "No posts yet"}</p><p className="mt-2 text-sm text-zinc-500">{profileTab === "reels" ? "Your videos will appear here." : "Share your first piece of work."}</p>{profileTab === "posts" && <button type="button" onClick={onCreatePost} className="mt-5 rounded-full bg-gradient-to-r from-[#e5c47e] to-[#bd954f] px-6 py-2.5 text-[11px] font-semibold text-black">Create post</button>}</div> : <div className="mt-1 grid grid-cols-3 gap-[2px]">{visiblePosts.map(post => <div key={post.id} className="aspect-square overflow-hidden bg-[#101010]">{(post.videoUrl || post.videoKey) ? <StoredVideo videoKey={post.videoKey} videoUrl={post.videoUrl} poster={post.image} muted playsInline className="h-full w-full object-cover" /> : <img src={post.image} alt={post.caption} loading="lazy" className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" />}</div>)}</div>}
      <AnimatePresence>{connectionsTab && userId && <ConnectionsModal profileId={userId} initialTab={connectionsTab} following={following} currentUsername={profile.username} onToggleFollow={onToggleFollow} onClose={() => setConnectionsTab(null)} />}</AnimatePresence>
    </div>
  );
};
interface UserProfileModalProps {
  username: string;
  posts: Post[];
  following: string[];
  currentUsername: string;
  onToggleFollow: (username: string) => void;
  onMessage: (username: string) => void;
  onClose: () => void;
}

const UserProfileModal: React.FC<UserProfileModalProps> = ({
  username,
  posts,
  following,
  currentUsername,
  onToggleFollow,
  onMessage,
  onClose,
}) => {
  const userPosts = posts.filter((p) => p.user === username && p.image);
  const author = posts.find((p) => p.user === username);
  const isOwn = username === currentUsername;
  const isFollowing = following.includes(username);
  const [expandedPost, setExpandedPost] = useState<Post | null>(null);
  const [isPostZoomed, setIsPostZoomed] = useState(false);

  useEffect(() => {
    if (!expandedPost) setIsPostZoomed(false);
  }, [expandedPost]);

  useEffect(() => {
    if (!expandedPost) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpandedPost(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [expandedPost]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full sm:max-w-md max-h-[88vh] overflow-y-auto bg-[#0c0c0c] rounded-t-3xl sm:rounded-2xl border border-white/[0.08]"
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-white/[0.06]">
          <span className="text-sm font-medium truncate">{username}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
          >
            <span className="text-xl leading-none" aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="px-5 pt-5 pb-6">
          <div className="flex items-center gap-5">
            {author?.avatar ? (
              <img src={author.avatar} alt={username} className="w-20 h-20 rounded-full object-cover ring-1 ring-gold/40 p-0.5" />
            ) : (
              <div className="w-20 h-20 rounded-full bg-zinc-900" />
            )}
            <div>
              <span className="block font-display text-2xl">{userPosts.length}</span>
              <span className="block text-[9px] uppercase tracking-[0.1em] text-zinc-500 whitespace-nowrap">Posts</span>
            </div>
          </div>

          <h2 className="font-display text-xl tracking-wide mt-4">{username}</h2>

          {isOwn ? (
            <p className="mt-4 text-sm text-zinc-500">This is your profile.</p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onToggleFollow(username)}
                aria-pressed={isFollowing}
                className={`h-10 rounded-xl text-[12px] uppercase tracking-[0.16em] font-medium transition ${
                  isFollowing
                    ? "border border-white/[0.12] text-zinc-300 hover:border-white/25"
                    : "bg-gold text-black"
                }`}
              >
                {isFollowing ? "Following" : "Follow"}
              </button>
              <button
                type="button"
                onClick={() => onMessage(username)}
                className="h-10 rounded-xl border border-white/[0.12] text-[12px] uppercase tracking-[0.16em] font-medium text-white hover:border-white/25 transition"
              >
                Message
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-white/[0.06]">
          {userPosts.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-12">No posts yet.</p>
          ) : (
            <div className="grid grid-cols-3 gap-1 p-1">
              {userPosts.map((post) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => setExpandedPost(post)}
                  aria-label={`View post by ${post.user}`}
                  className="aspect-square overflow-hidden bg-zinc-950 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  {(post.videoUrl || post.videoKey) ? (
                    <StoredVideo videoKey={post.videoKey} videoUrl={post.videoUrl} poster={post.image} muted playsInline className="w-full h-full object-cover" />
                  ) : (
                    <img src={post.image} alt={post.caption} loading="lazy" className="w-full h-full object-cover transition-transform duration-300 hover:scale-105" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>

      <AnimatePresence>
        {expandedPost && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/95 p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Expanded post"
            onClick={() => setExpandedPost(null)}
          >
            <button
              type="button"
              onClick={() => setExpandedPost(null)}
              aria-label="Close expanded post"
              className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              className="relative flex h-full w-full items-center justify-center overflow-auto"
              onClick={(event) => event.stopPropagation()}
            >
              {(expandedPost.videoUrl || expandedPost.videoKey) ? (
                <StoredVideo
                  videoKey={expandedPost.videoKey}
                  videoUrl={expandedPost.videoUrl}
                  poster={expandedPost.image}
                  controls
                  playsInline
                  className="max-h-full max-w-full rounded-lg object-contain"
                />
              ) : (
                <img
                  src={expandedPost.image}
                  alt={expandedPost.caption || "Post"}
                  onClick={() => setIsPostZoomed((value) => !value)}
                  className={`max-h-full max-w-full rounded-lg object-contain transition-transform duration-300 cursor-zoom-in ${isPostZoomed ? "scale-[1.8] cursor-zoom-out" : ""}`}
                  style={{ transformOrigin: "center center" }}
                />
              )}
            </div>
            {expandedPost.caption && (
              <div className="absolute bottom-4 left-4 right-4 mx-auto max-w-2xl rounded-xl bg-black/60 px-4 py-3 text-center text-sm text-white/90 backdrop-blur-md">
                {expandedPost.caption}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

interface ComingSoonProps {
    title: string;
    icon: React.ElementType;
}
const ComingSoon: React.FC<ComingSoonProps> = ({ title, icon: Icon }) => (
    <div className="h-screen flex flex-col items-center justify-center p-8 text-center pb-32">
        <div className="w-20 h-20 rounded-full bg-white/5 flex items-center justify-center mb-6 animate-pulse-slow">
            <Icon className="w-10 h-10 text-primary" />
        </div>
        <h2 className="text-2xl font-bold mb-2">{title}</h2>
        <p className="text-gray-400">This next-gen feature is currently being compiled by our neural networks.</p>
    </div>
);

// ---------- Direct messages: shared mapping helpers ----------
type DmMessageRow = { id: string; conversation_id: string; sender_id: string; body: string; created_at: string };

const parseMediaBody = (body: string): { type: "image" | "audio"; path: string } | null => {
  try {
    const media = JSON.parse(body.slice(8)) as { type: "image" | "audio"; path?: string };
    return media.path ? { type: media.type, path: media.path } : null;
  } catch { return null; }
};

const isPostUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

const parsePostBody = (body: string): string | null => {
  try {
    const ref = JSON.parse(body.slice(7)) as { postId?: string };
    // The posts.id column is UUID. Ignore legacy demo/timestamp IDs before
    // they can poison a PostgREST in.(...) query with error 22P02.
    return isPostUuid(ref.postId) ? ref.postId : null;
  } catch { return null; }
};

const parseSharedPostSnapshot = (body: string): SharedPostPreview | null => {
  try {
    const ref = JSON.parse(body.slice(7)) as Partial<SharedPostPreview>;
    if (!ref.postId || !ref.mediaUrl || !/^https?:\/\//i.test(ref.mediaUrl)) return null;
    return {
      postId: String(ref.postId),
      creator: String(ref.creator || "Member").replace(/^@/, ""),
      mediaUrl: ref.mediaUrl,
      mediaType: ref.mediaType === "video" ? "video" : "image",
      caption: String(ref.caption || ""),
    };
  } catch { return null; }
};

const toUiMessage = (row: DmMessageRow, sharedPostById: Map<string, SharedPostPreview>, signedByPath: Map<string, string>): Message => {
  const body = typeof row.body === "string" ? row.body : "";
  const timestamp = new Date(row.created_at);
  if (body.startsWith("MSPOST:")) {
    const postId = parsePostBody(body);
    const snapshot = parseSharedPostSnapshot(body);
    if (postId || snapshot) {
      // Prefer the live post record; use the message snapshot when the post is
      // hidden by RLS, deleted later, or temporarily unavailable.
      const sharedPost = (postId ? sharedPostById.get(postId) : undefined) || snapshot || null;
      return { id: row.id, text: sharedPost?.mediaType === "video" ? "Shared a reel" : "Shared a post", senderId: row.sender_id, timestamp, isSharedPost: true, sharedPost };
    }
    return { id: row.id, text: "Shared content is unavailable", senderId: row.sender_id, timestamp, isSharedPost: true, sharedPost: null };
  }
  if (body.startsWith("MSMEDIA:")) {
    const media = parseMediaBody(body);
    if (media) {
      const mediaUrl = signedByPath.get(media.path);
      return { id: row.id, text: "", senderId: row.sender_id, timestamp, mediaType: media.type, ...(mediaUrl ? { mediaUrl } : {}) };
    }
  }
  return { id: row.id, text: body, senderId: row.sender_id, timestamp };
};

const resolveSharedPosts = async (rows: DmMessageRow[]): Promise<Map<string, SharedPostPreview>> => {
  const result = new Map<string, SharedPostPreview>();
  const postIds = [...new Set(rows.flatMap(row => (typeof row.body === "string" && row.body.startsWith("MSPOST:") ? [parsePostBody(row.body)] : [])).filter((id): id is string => !!id))];
  if (!postIds.length) return result;
  const { data: posts, error } = await supabase.from("posts").select("id,user_id,media_url,media_type,caption").in("id", postIds);
  if (error) { console.error("Could not resolve shared post previews", error); return result; }
  const ownerIds = [...new Set((posts || []).map(post => post.user_id))];
  const ownersResult = ownerIds.length ? await supabase.from("profiles").select("id,username,display_name").in("id", ownerIds) : null;
  const ownerById = new Map((ownersResult?.data || []).map(owner => [owner.id, owner]));
  (posts || []).forEach(post => {
    const owner = ownerById.get(post.user_id);
    result.set(String(post.id), {
      postId: String(post.id),
      creator: owner?.username || owner?.display_name || "Member",
      mediaUrl: post.media_url,
      mediaType: post.media_type === "video" ? "video" : "image",
      caption: post.caption || "",
    });
  });
  return result;
};

const signMediaRows = async (rows: DmMessageRow[]): Promise<Map<string, string>> => {
  const result = new Map<string, string>();
  const paths = [...new Set(rows.flatMap(row => {
    if (typeof row.body !== "string" || !row.body.startsWith("MSMEDIA:")) return [];
    const media = parseMediaBody(row.body);
    return media ? [media.path] : [];
  }))];
  if (!paths.length) return result;
  const { data, error } = await supabase.storage.from("chat-media").createSignedUrls(paths, 3600);
  if (error) { console.error("Could not sign chat media URLs", error); return result; }
  (data || []).forEach(item => { if (item.path && item.signedUrl) result.set(item.path, item.signedUrl); });
  return result;
};

const sortByLastMessage = (list: Conversation[]): Conversation[] =>
  [...list].sort((a, b) =>
    (b.messages[b.messages.length - 1]?.timestamp.getTime() || 0) - (a.messages[a.messages.length - 1]?.timestamp.getTime() || 0));

const loadLatestMessages = async (conversationIds: string[]): Promise<DmMessageRow[]> => {
  if (!conversationIds.length) return [];
  const { data, error } = await supabase.rpc("inbox_last_messages", { conversation_ids: conversationIds });
  if (!error && data) return data as DmMessageRow[];
  if (error) console.warn("inbox_last_messages is missing; run supabase/dm_performance.sql. Using fallback.", error.message);
  const { data: fallback, error: fallbackError } = await supabase.from("messages")
    .select("id,conversation_id,sender_id,body,created_at")
    .in("conversation_id", conversationIds)
    .order("created_at", { ascending: false })
    .limit(200);
  if (fallbackError) { console.error("Could not load inbox previews", fallbackError); return []; }
  const seen = new Set<string>();
  const latest: DmMessageRow[] = [];
  for (const row of (fallback || []) as DmMessageRow[]) {
    if (!seen.has(row.conversation_id)) { seen.add(row.conversation_id); latest.push(row); }
  }
  return latest;
};

// --- Main App Component ---
const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    const email = session?.user?.email || "guest";
    const key = `mysocial_settings_${email}`;
    const migrationKey = `mysocial_theme_default_light_v1_${email}`;
    try {
      const saved = localStorage.getItem(key);
      const preferences = saved ? JSON.parse(saved) : {};
      if (!localStorage.getItem(migrationKey)) {
        const migrated = { ...preferences, theme: "light" };
        localStorage.setItem(key, JSON.stringify(migrated));
        localStorage.setItem(migrationKey, "1");
        document.documentElement.dataset.msTheme = "light";
      } else {
        document.documentElement.dataset.msTheme = preferences.theme === "dark" || preferences.theme === "system"
          ? (preferences.theme === "system" ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : "dark")
          : "light";
      }
    } catch (error) {
      document.documentElement.dataset.msTheme = "light";
      console.error("Could not restore appearance preferences", error);
    }
  }, [session?.user?.email]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) console.error("Could not restore Supabase session", error);
      if (mounted) {
        setSession(data.session);
        setAuthLoading(false);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthLoading(false);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user) {
      setUserProfile({
        ...INITIAL_PROFILE,
        name: "",
        username: "",
        bio: "",
        website: "",
        avatar: "",
        stats: { posts: "0", followers: "0", following: "0" },
      });
      return;
    }
    setUserProfile({
      ...INITIAL_PROFILE,
      name: "",
      username: "",
      bio: "",
      website: "",
      avatar: "",
      stats: { posts: "0", followers: "0", following: "0" },
    });
    let cancelled = false;
    const loadProfile = async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("username, display_name, bio, website, avatar_url")
        .eq("id", session.user.id)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
        console.error("Could not load profile", error);
        return;
      }
      if (data) {
        setUserProfile(prev => ({
          ...prev,
          name: data.display_name || data.username || "",
          username: data.username || "",
          bio: data.bio || "",
          website: data.website || "",
          avatar: data.avatar_url || "",
        }));
      } else {
        const metadata = session.user.user_metadata || {};
        const emailName = (session.user.email || "member").split("@")[0].toLowerCase().replace(/[^a-z0-9_.]/g, "");
        const username = String(metadata.username || emailName || "member").slice(0, 24);
        const initial = {
          id: session.user.id,
          username,
          display_name: String(metadata.display_name || username),
          bio: "",
          website: "",
          avatar_url: "",
        };
        const { error: insertError } = await supabase.from("profiles").upsert(initial);
        if (insertError) console.error("Could not create profile", insertError);
        if (!cancelled) setUserProfile(prev => ({
          ...prev,
          name: initial.display_name,
          username: initial.username,
          bio: initial.bio,
          website: initial.website,
        }));
      }
    };
    void loadProfile();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.search).get("open") === "notifications" ? "notifications" : "home");
  useEffect(() => {
    setConversations([]);
    setActiveConversationId(null);
    setViewingUser(null);
    setActiveTab("home");
  }, [session?.user?.id]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    if (!session?.user?.id) { setUnreadNotifications(0); return; }
    let alive = true;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refreshCount = async (force = false) => {
      try {
        // This is the full notification preload, not just an unread-count query.
        const rows = await fetchNotificationRows(session.user.id, force);
        if (alive) setUnreadNotifications(rows.filter(item => !item.read_at).length);
      } catch (error) {
        console.error("Could not preload notifications after login", error);
      }
    };
    void refreshCount();
    const channel = supabase.channel(`notification-count-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `recipient_id=eq.${session.user.id}` }, (payload) => {
        if (!alive) return;
        invalidateNotificationFetch(session.user.id);
        if (payload.eventType === "INSERT" && (payload.new as { read_at?: string | null }).read_at == null) {
          setUnreadNotifications(count => count + 1);
          return;
        }
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => { if (alive) void refreshCount(true); }, 300);
      })
      .subscribe();
    return () => {
      alive = false;
      if (refreshTimer) clearTimeout(refreshTimer);
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id]);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile>({
    ...INITIAL_PROFILE,
    name: "",
    username: "",
    bio: "",
    website: "",
    avatar: "",
    stats: { posts: "0", followers: "0", following: "0" },
  });


  const [stories, setStories] = useState<Story[]>([]);
  const [likedStoryIds, setLikedStoryIds] = useState<string[]>([]);

  const refreshStories = useCallback(async () => {
    const currentUserId = session?.user?.id;
    if (!currentUserId) { setStories([]); setLikedStoryIds([]); return; }
    let mutualUserIds: string[];
    try {
      mutualUserIds = await getMutualFollowIds(currentUserId);
    } catch (error) {
      console.error("Could not resolve mutual story audience", error);
      return;
    }
    const { data: rows, error } = await supabase
      .from("stories")
      .select("id,user_id,media_url,media_type,created_at,expires_at")
      .in("user_id", mutualUserIds)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false });
    if (error) { console.error("Could not load stories", error); return; }
    const storyRows = rows || [];
    if (!storyRows.length) { setStories([]); setLikedStoryIds([]); return; }
    const userIds = [...new Set(storyRows.map((row) => row.user_id))];
    const ownStoryIds = storyRows.filter((row) => row.user_id === currentUserId).map((row) => row.id);
    const [likedResult, profilesResult, viewsResult] = await Promise.all([
      supabase.from("story_likes").select("story_id").eq("user_id", currentUserId).in("story_id", storyRows.map((row) => row.id)),
      supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", userIds),
      ownStoryIds.length
        ? supabase.from("story_views").select("story_id,viewer_id,viewed_at").in("story_id", ownStoryIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const { data: likedRows, error: likedRowsError } = likedResult;
    const { data: profiles, error: profileError } = profilesResult;
    const { data: viewerRowsResult, error: viewsError } = viewsResult;
    if (likedRowsError) console.error("Could not load story likes", likedRowsError);
    else setLikedStoryIds((likedRows || []).map((row) => row.story_id));
    if (profileError) { console.error("Could not load story profiles", profileError); return; }
    if (viewsError) console.error("Could not load story views", viewsError);
    const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
    const viewerRows: Array<{ story_id: string; viewer_id: string; viewed_at?: string }> = viewerRowsResult || [];
    const viewerIds = [...new Set(viewerRows.map((view) => view.viewer_id))];
    let viewerProfiles: Array<{ id: string; username: string | null; display_name: string | null; avatar_url: string | null }> = [];
    let viewerFollowRows: Array<{ follower_id: string; following_id: string }> = [];
    if (viewerIds.length) {
      const [viewerProfilesResult, viewerFollowsResult] = await Promise.all([
        supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", viewerIds),
        supabase.from("follows").select("follower_id,following_id").eq("status", "accepted")
          .or(`follower_id.eq.${currentUserId},following_id.eq.${currentUserId}`),
      ]);
      if (viewerProfilesResult.error) console.error("Could not load story viewer profiles", viewerProfilesResult.error);
      else viewerProfiles = viewerProfilesResult.data || [];
      if (viewerFollowsResult.error) console.error("Could not load story viewer relationships", viewerFollowsResult.error);
      else viewerFollowRows = (viewerFollowsResult.data || []).filter(row => viewerIds.includes(row.follower_id) || viewerIds.includes(row.following_id));
    }
    const outgoingViewerIds = new Set(viewerFollowRows.filter(row => row.follower_id === currentUserId).map(row => row.following_id));
    const incomingViewerIds = new Set(viewerFollowRows.filter(row => row.following_id === currentUserId).map(row => row.follower_id));
    const viewerById = new Map(viewerProfiles.map(profile => [profile.id, profile]));
    const mappedStories = storyRows.map((row) => {
      const profile = profileById.get(row.user_id);
      const isVideo = row.media_type === "video";
      return {
        id: row.id,
        userId: row.user_id,
        user: profile?.username || profile?.display_name || "Member",
        img: isVideo ? (profile?.avatar_url || "") : row.media_url,
        avatar: profile?.avatar_url || row.media_url,
        videoUrl: isVideo ? row.media_url : undefined,
        isUser: row.user_id === currentUserId,
        createdAt: new Date(row.created_at).getTime(),
        expiresAt: row.expires_at,
        viewers: viewerRows.filter((view) => view.story_id === row.id)
          .map((view) => {
            const viewer = viewerById.get(view.viewer_id);
            const isFollowing = outgoingViewerIds.has(view.viewer_id);
            const followsYou = incomingViewerIds.has(view.viewer_id);
            return {
              id: view.viewer_id,
              username: viewer?.username || viewer?.display_name || "member",
              displayName: viewer?.display_name || viewer?.username || "Member",
              avatar: viewer?.avatar_url || undefined,
              seenAt: view.viewed_at,
              relationship: isFollowing && followsYou ? "mutual" : isFollowing ? "following" : "follow",
            } as StoryViewerEntry;
          }),
      };
    });
    const storiesByOwner = new Map<string, Story[]>();
    mappedStories.forEach((story) => {
      const ownerKey = story.userId || story.user;
      const ownerStories = storiesByOwner.get(ownerKey) || [];
      ownerStories.push(story);
      storiesByOwner.set(ownerKey, ownerStories);
    });
    setStories([...storiesByOwner.values()].flatMap((ownerStories) =>
      ownerStories.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    ));
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id) { setStories([]); return; }
    void refreshStories();
    let refreshTimer: number | undefined;
    const scheduleRefresh = (relationshipsChanged = false) => {
      if (relationshipsChanged) invalidateMutualFollowCache(session.user.id);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => { void refreshStories(); }, 250);
    };
    const channel = supabase.channel(`stories-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "stories" }, () => scheduleRefresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "story_views" }, () => scheduleRefresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "story_likes", filter: "user_id=eq." + session.user.id }, () => scheduleRefresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "follows" }, () => scheduleRefresh(true))
      .subscribe();
    const expiryTimer = window.setInterval(() => { void refreshStories(); }, 60000);
    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      window.clearInterval(expiryTimer);
      void supabase.removeChannel(channel);
    };
  }, [session?.user?.id, refreshStories]);
  const [posts, setPosts] = useState<Post[]>([]);

  // Home is built from shared Supabase records, limited to the signed-in user
  // and accounts with an accepted follow in both directions.
  const refreshFeed = useCallback(async () => {
    const currentUserId = session?.user?.id;
    if (!currentUserId) { setPosts([]); return; }
    let audienceIds: string[];
    try {
      audienceIds = await getMutualFollowIds(currentUserId);
    } catch (error) {
      console.error("Could not resolve mutual feed audience", error);
      return;
    }
    const { data: postRows, error: postError } = await supabase
      .from("posts")
      .select("id,user_id,media_url,media_type,caption,location,created_at")
      .in("user_id", audienceIds)
      .order("created_at", { ascending: false })
      .limit(30);
    if (postError) { console.error("Could not load home feed", postError); return; }
    if (!postRows?.length) { setPosts([]); return; }
    const postIds = postRows.map(row => row.id);
    const actorIds = [...new Set(postRows.map(row => row.user_id))];
    const [{ data: likeRows, error: likeError }, { data: commentRows, error: commentError }, { data: profiles, error: profileError }] = await Promise.all([
      supabase.from("likes").select("post_id,user_id").in("post_id", postIds),
      supabase.from("comments").select("id,post_id,user_id,body,created_at").in("post_id", postIds).order("created_at", { ascending: false }).limit(150),
      supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", actorIds),
    ]);
    if (likeError) console.error("Could not load feed likes", likeError);
    if (commentError) console.error("Could not load feed comments", commentError);
    if (profileError) { console.error("Could not load feed profiles", profileError); return; }
    const commentActorIds = [...new Set((commentRows || []).map(row => row.user_id))];
    const { data: commentProfiles, error: commentProfileError } = commentActorIds.length
      ? await supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", commentActorIds)
      : { data: [], error: null };
    if (commentProfileError) console.error("Could not resolve comment authors", commentProfileError);
    const profileById = new Map([...(profiles || []), ...(commentProfiles || [])].map(profile => [profile.id, profile]));
    const likesByPost = new Map<string, Array<{ post_id: string; user_id: string }>>();
    (likeRows || []).forEach(like => {
      const group = likesByPost.get(like.post_id) || [];
      group.push(like);
      likesByPost.set(like.post_id, group);
    });
    const commentsByPost = new Map<string, typeof commentRows>();
    (commentRows || []).forEach(comment => {
      const group = commentsByPost.get(comment.post_id) || [];
      group.push(comment);
      commentsByPost.set(comment.post_id, group);
    });
    const mapped = postRows.map(row => {
      const profile = profileById.get(row.user_id);
      const isVideo = row.media_type === "video";
      const postLikes = likesByPost.get(row.id) || [];
      const postComments = (commentsByPost.get(row.id) || []).slice().reverse().map(comment => {
        const author = profileById.get(comment.user_id);
        return { id: comment.id, user: author?.username || author?.display_name || "Member", text: comment.body, avatar: author?.avatar_url || "" };
      });
      return {
        id: row.id,
        user: profile?.username || profile?.display_name || "Member",
        avatar: profile?.avatar_url || "",
        image: isVideo ? (profile?.avatar_url || "") : row.media_url,
        videoUrl: isVideo ? row.media_url : undefined,
        isReel: isVideo,
        likes: postLikes.length,
        liked: postLikes.some(like => like.user_id === currentUserId),
        caption: row.caption || "",
        location: row.location || undefined,
        comments: postComments,
      } as Post;
    });
    setPosts(mapped);
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id) { setPosts([]); return; }
    void refreshFeed();
    let refreshTimer: number | undefined;
    const scheduleRefresh = (relationshipsChanged = false) => {
      if (relationshipsChanged) invalidateMutualFollowCache(session.user.id);
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => { void refreshFeed(); }, 250);
    };
    const channel = supabase.channel(`home-feed-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, () => scheduleRefresh())
      // Likes and comments are updated optimistically in the UI. Avoid a full
      // feed reload for every global interaction from unrelated users.
      .on("postgres_changes", { event: "*", schema: "public", table: "follows" }, () => scheduleRefresh(true))
      .subscribe();
    return () => { if (refreshTimer) window.clearTimeout(refreshTimer); void supabase.removeChannel(channel); };
  }, [session?.user?.id, refreshFeed]);

  const [savedPostIds, setSavedPostIds] = useState<Array<number | string>>(() => {
    const saved = localStorage.getItem('savedPostIds');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Failed to load saved posts", e);
      }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('savedPostIds', JSON.stringify(savedPostIds));
  }, [savedPostIds]);

  const handleToggleSave = (postId: number | string) => {
    setSavedPostIds(prev => 
      prev.includes(postId) 
        ? prev.filter(id => id !== postId) 
        : [...prev, postId]
    );
  };
  
  const [following, setFollowing] = useState<string[]>([]);

  // The signed-in account's server relationships are authoritative; never reuse
  // another account's browser-only follow list on a shared device.
  useEffect(() => {
    let cancelled = false;
    const loadFollowing = async () => {
      const userId = session?.user?.id;
      if (!userId) {
        setFollowing([]);
        return;
      }
      const { data: relations, error: relationError } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", userId)
        .eq("status", "accepted");
      if (relationError) {
        console.error("Could not load following relationships", relationError);
        return;
      }
      const ids = [...new Set((relations || []).map(row => row.following_id))];
      if (!ids.length) {
        if (!cancelled) setFollowing([]);
        return;
      }
      const { data: profiles, error: profileError } = await supabase
        .from("profiles")
        .select("username")
        .in("id", ids);
      if (profileError) {
        console.error("Could not resolve following usernames", profileError);
        return;
      }
      if (!cancelled) setFollowing((profiles || []).map(row => row.username).filter((name): name is string => Boolean(name)));
    };
    void loadFollowing();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  const handleToggleFollow = async (username: string) => {
    if (!session?.user?.id || !username || username === userProfile.username) return;
    const { data: target, error: lookupError } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
    if (lookupError || !target?.id) { console.error("Could not find follow target", lookupError); return; }
    const isFollowingNow = following.includes(username);
    if (isFollowingNow) {
      const { error } = await supabase.from("follows").delete().eq("follower_id", session.user.id).eq("following_id", target.id);
      if (error) { console.error("Could not unfollow", error); return; }
      setFollowing(prev => prev.filter(u => u !== username));
    } else {
      const { data: followStatus, error } = await supabase.rpc("request_follow", { target_user: target.id });
      if (error) { console.error("Could not follow", error); return; }
      if (followStatus === "accepted") {
        setFollowing(prev => prev.includes(username) ? prev : [...prev, username]);
      }
    }
  };

  const handleLikeNotification = async (username: string, postId: number | string, liked: boolean) => {
    if (!session?.user?.id || !username || username === userProfile.username) return;
    const likeResult = liked
      ? await supabase.from("likes").upsert(
          { post_id: String(postId), user_id: session.user.id },
          { onConflict: "post_id,user_id" }
        )
      : await supabase.from("likes").delete().eq("post_id", String(postId)).eq("user_id", session.user.id);
    if (likeResult.error) { console.error("Could not persist post like", likeResult.error); return; }
    if (!liked) return;
    const { data: target, error: lookupError } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
    if (lookupError || !target?.id) return;
    const { error } = await supabase.from("notifications").insert({
      recipient_id: target.id,
      actor_id: session.user.id,
      actor_username: userProfile.username,
      actor_display_name: userProfile.name,
      actor_avatar_url: userProfile.avatar,
      type: "like",
      post_ref: String(postId),
    });
    if (error) console.error("Could not create like notification", error);
  };

  const handleDeletePost = async (postId: number | string) => {
    const doomed = posts.find(p => String(p.id) === String(postId));
    if (!session?.user?.id || !doomed) return;
    const { error } = await supabase.from("posts").delete().eq("id", String(postId)).eq("user_id", session.user.id);
    if (error) { console.error("Could not delete post", error); alert("Post could not be deleted. Please try again."); return; }
    const mediaUrl = doomed.videoUrl || doomed.image;
    const marker = "/object/public/social-media/";
    if (mediaUrl.includes(marker)) {
      const storagePath = decodeURIComponent(mediaUrl.split(marker)[1].split("?")[0]);
      const { error: storageError } = await supabase.storage.from("social-media").remove([storagePath]);
      if (storageError) console.error("Could not remove post media", storageError);
    }
    setPosts(prev => prev.filter(p => String(p.id) !== String(postId)));
    setSavedPostIds(prev => prev.filter(id => String(id) !== String(postId)));
  };

  const handleDeleteStory = async (storyId: number | string) => {
    const doomed = stories.find((story) => String(story.id) === String(storyId));
    if (!session?.user?.id || !doomed || !doomed.isUser) return;
    const { error } = await supabase.from("stories").delete().eq("id", storyId).eq("user_id", session.user.id);
    if (error) {
      console.error("Could not delete story", error);
      alert("استوری حذف نشد. دوباره تلاش کن.");
      return;
    }
    const mediaUrl = doomed.videoUrl || (doomed.img.startsWith("http") ? doomed.img : "");
    const marker = "/object/public/social-media/";
    if (mediaUrl.includes(marker)) {
      const storagePath = decodeURIComponent(mediaUrl.split(marker)[1].split("?")[0]);
      const { error: storageError } = await supabase.storage.from("social-media").remove([storagePath]);
      if (storageError) console.error("Could not remove story media", storageError);
    }
    setStories((previous) => previous.filter((story) => String(story.id) !== String(storyId)));
  };

  const handleToggleStoryLike = async (storyId: string) => {
    if (storyId.startsWith("demo-story-")) return;
    const userId = session?.user?.id;
    if (!userId || !storyId) return;
    const wasLiked = likedStoryIds.includes(storyId);
    setLikedStoryIds((current) => wasLiked ? current.filter((id) => id !== storyId) : [...current, storyId]);
    const result = wasLiked
      ? await supabase.from("story_likes").delete().eq("story_id", storyId).eq("user_id", userId)
      : await supabase.from("story_likes").insert({ story_id: storyId, user_id: userId });
    if (result.error) {
      console.error("Could not update story like", result.error);
      setLikedStoryIds((current) => wasLiked ? [...current, storyId] : current.filter((id) => id !== storyId));
      alert("لایک استوری ثبت نشد. دوباره تلاش کن.");
    }
  };

  const handleViewStory = useCallback(async (story: Story) => {
    if (!session?.user?.id || story.isUser || story.isDemo || typeof story.id !== "string") return;
    const { error } = await supabase.from("story_views").upsert(
      { story_id: story.id, viewer_id: session.user.id },
      { onConflict: "story_id,viewer_id", ignoreDuplicates: true }
    );
    if (error) console.error("Could not record story view", error);
  }, [session?.user?.id]);

  const [viewingUser, setViewingUser] = useState<string | null>(null);

  // Messaging State
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [sharePostDraft, setSharePostDraft] = useState<Post | null>(null);

  const conversationsRef = useRef<Conversation[]>([]);
  conversationsRef.current = conversations;

  const refreshConversations = async () => {
    const currentUserId = session?.user?.id;
    if (!currentUserId) { setConversations([]); return; }
    const { data: memberships, error: membershipError } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", currentUserId);
    if (membershipError) { console.error("Could not load conversations", membershipError); return; }
    const conversationIds = [...new Set((memberships || []).map(row => row.conversation_id))];
    if (!conversationIds.length) { setConversations([]); return; }
    const [{ data: conversationRows, error: conversationError }, { data: memberRows, error: memberError }] = await Promise.all([
      supabase.from("conversations").select("id,status,requested_by").in("id", conversationIds),
      supabase.from("conversation_members").select("conversation_id,user_id").in("conversation_id", conversationIds),
    ]);
    if (conversationError || memberError) { console.error("Could not load direct messages", conversationError || memberError); return; }
    const visibleRows = (conversationRows || []).filter(row => row.status === "accepted" || row.status === "pending");
    const visibleIds = new Set(visibleRows.map(row => row.id));
    const otherIds = [...new Set((memberRows || []).filter(row => visibleIds.has(row.conversation_id) && row.user_id !== currentUserId).map(row => row.user_id))];
    if (!otherIds.length) { setConversations([]); return; }

    const latestRows = await loadLatestMessages([...visibleIds]);
    const latestByConversation = new Map(latestRows.map(row => [row.conversation_id, row]));
    const sharedPostById = await resolveSharedPosts(latestRows);
    const { data: profiles, error: profileError } = await supabase.from("profiles").select("id,username,display_name,avatar_url").in("id", otherIds);
    if (profileError) { console.error("Could not load chat profiles", profileError); return; }
    const profileById = new Map((profiles || []).map(profile => [profile.id, profile]));

    const mapped: Conversation[] = [];
    for (const row of visibleRows) {
      const otherMember = (memberRows || []).find(member => member.conversation_id === row.id && member.user_id !== currentUserId);
      const profile = otherMember ? profileById.get(otherMember.user_id) : null;
      if (!profile) continue;
      const latest = latestByConversation.get(row.id);
      mapped.push({
        id: row.id,
        status: row.status,
        requestedBy: row.requested_by || undefined,
        user: { name: profile.display_name || profile.username || "User", username: profile.username || "", avatar: profile.avatar_url || "", isOnline: false },
        messages: latest ? [toUiMessage(latest, sharedPostById, new Map())] : [],
        unreadCount: 0,
        historyLoaded: false,
      });
    }

    setConversations(current => {
      const previous = new Map(current.map(item => [item.id, item]));
      return sortByLastMessage(mapped.map(next => {
        const old = previous.get(next.id);
        if (!old?.historyLoaded) return next;
        const known = new Set(old.messages.map(message => message.id));
        return {
          ...old,
          status: next.status,
          requestedBy: next.requestedBy,
          user: next.user,
          messages: [...old.messages, ...next.messages.filter(message => !known.has(message.id))],
        };
      }));
    });
  };

  const loadConversationHistory = async (conversationId: string) => {
    const { data, error } = await supabase.from("messages")
      .select("id,conversation_id,sender_id,body,created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) { console.error("Could not load this conversation", error); return; }
    const rows = [...((data || []) as DmMessageRow[])].reverse();
    const [sharedPostById, signedByPath] = await Promise.all([resolveSharedPosts(rows), signMediaRows(rows)]);
    const fetched = rows.map(row => toUiMessage(row, sharedPostById, signedByPath));
    const fetchedIds = new Set(fetched.map(message => message.id));
    setConversations(current => sortByLastMessage(current.map(item => {
      if (item.id !== conversationId) return item;
      const extra = item.messages.filter(message => !fetchedIds.has(message.id));
      return { ...item, historyLoaded: true, messages: [...fetched, ...extra] };
    })));
  };

  const activeNeedsHistory = conversations.find(item => item.id === activeConversationId && !item.historyLoaded)?.id ?? null;
  useEffect(() => {
    if (activeNeedsHistory) void loadConversationHistory(activeNeedsHistory);
  }, [activeNeedsHistory]);

  useEffect(() => {
    void refreshConversations();
    if (!session?.user?.id) return;
    let refreshTimer: number | undefined;
    const scheduleRefresh = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => { void refreshConversations(); }, 400);
    };
    const channel = supabase.channel("direct-messages-" + session.user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (payload) => {
        const row = payload.new as DmMessageRow;
        const target = conversationsRef.current.find(item => item.id === row.conversation_id);
        if (!target) { scheduleRefresh(); return; }
        const body = typeof row.body === "string" ? row.body : "";
        if (body.startsWith("MSMEDIA:") || body.startsWith("MSPOST:")) { scheduleRefresh(); return; }
        if (target.messages.some(message => message.id === row.id)) return;
        const message = toUiMessage(row, new Map(), new Map());
        setConversations(current => sortByLastMessage(current.map(item =>
          item.id === row.conversation_id ? { ...item, messages: [...item.messages, message] } : item
        )));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (payload) => {
        if (payload.eventType !== "INSERT") scheduleRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "conversations" }, scheduleRefresh)
      .subscribe();
    return () => { if (refreshTimer) window.clearTimeout(refreshTimer); void supabase.removeChannel(channel); };
  }, [session?.user?.id]);

  const handleUpdateProfile = async (updatedProfile: UserProfile) => {
    if (!session?.user) return;
    const { error } = await supabase.from("profiles").upsert({
      id: session.user.id,
      username: updatedProfile.username.trim().toLowerCase(),
      display_name: updatedProfile.name.trim(),
      bio: updatedProfile.bio,
      website: updatedProfile.website,
      avatar_url: updatedProfile.avatar,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.error("Could not save profile to Supabase", error);
      alert("Your profile could not be saved. Please try again.");
      return;
    }
    setUserProfile(updatedProfile);
  };

  const handleAddStory = async (img: string, videoFile?: File) => {
    if (!session?.user?.id) {
      alert("برای انتشار استوری ابتدا وارد حساب کاربری شو.");
      return;
    }
    const id = crypto.randomUUID();
    let mediaPath = "";
    let uploadStage = "آماده‌سازی فایل";
    try {
      const mediaBlob = videoFile || await (await fetch(img)).blob();
      if (!mediaBlob.size) throw new Error("فایل انتخاب‌شده خالی است.");
      if (mediaBlob.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error("حجم فایل از سقف مجاز ۲۰۰ مگابایت بیشتر است.");
      const extension = videoFile ? (videoFile.type.includes("webm") ? "webm" : "mp4") : "jpg";
      mediaPath = `${session.user.id}/stories/${id}.${extension}`;
      uploadStage = "آپلود فایل در فضای ذخیره‌سازی";
      const { error: uploadError } = await supabase.storage.from("social-media").upload(mediaPath, mediaBlob, {
        contentType: videoFile?.type || "image/jpeg",
        cacheControl: "3600",
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from("social-media").getPublicUrl(mediaPath);
      uploadStage = "ثبت استوری در پایگاه داده";
      const { error: insertError } = await supabase.from("stories").insert({
        user_id: session.user.id,
        media_url: publicData.publicUrl,
        media_type: videoFile ? "video" : "image",
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }).select("id").single();
      if (insertError) {
        await supabase.storage.from("social-media").remove([mediaPath]);
        throw insertError;
      }
      await refreshStories();
    } catch (error) {
      console.error("Could not publish story", { stage: uploadStage, error });
      const detail = error instanceof Error ? error.message : String(error);
      alert("استوری منتشر نشد (" + uploadStage + "): " + detail);
    }
  };

  const handleStoryReply = async (username: string, text: string) => {
    if (!session?.user?.id || !text.trim()) return;
    const existing = conversations.find(c => c.user.username === username && c.status === "accepted");
    let conversationId = existing?.id;
    if (!conversationId) {
      const { data: target, error: targetError } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
      if (targetError || !target?.id) { alert("ارسال پاسخ ممکن نشد؛ حساب کاربر پیدا نشد."); return; }
      const { data, error } = await supabase.rpc("create_conversation", { other_user: target.id });
      if (error || !data) { alert(error?.message || "ارسال پاسخ ممکن نشد."); return; }
      conversationId = data;
    }
    const { error } = await supabase.from("messages").insert({
      conversation_id: conversationId,
      sender_id: session.user.id,
      body: text.trim(),
    });
    if (error) { alert(error.message || "ارسال پاسخ انجام نشد."); return; }
    await refreshConversations();
  };

  const handleCreatePost = async (image: string, caption: string, videoUrl?: string, videoFile?: File) => {
    if (!session?.user?.id || !image || !image.trim()) return;
    const postId = crypto.randomUUID();
    let mediaPath = "";
    try {
      const externalVideoUrl = !videoFile && videoUrl?.trim() ? videoUrl.trim() : "";
      if (externalVideoUrl && !/^https?:\/\//i.test(externalVideoUrl)) throw new Error("Video URL must start with http:// or https://.");
      const mediaBlob = videoFile || (externalVideoUrl ? null : await (await fetch(image)).blob());
      if (mediaBlob && !mediaBlob.size) throw new Error("Selected media is empty.");
      if (mediaBlob && mediaBlob.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error("Media exceeds the 200 MB limit.");
      let mediaUrl = externalVideoUrl;
      if (mediaBlob) {
        const extension = videoFile ? (videoFile.type.includes("webm") ? "webm" : "mp4") : "jpg";
        mediaPath = `${session.user.id}/posts/${postId}.${extension}`;
        const { error: uploadError } = await supabase.storage.from("social-media").upload(mediaPath, mediaBlob, {
          contentType: videoFile?.type || "image/jpeg",
          cacheControl: "3600",
          upsert: false,
        });
        if (uploadError) throw uploadError;
        const { data: publicData } = supabase.storage.from("social-media").getPublicUrl(mediaPath);
        mediaUrl = publicData.publicUrl;
      }
      const { error: insertError } = await supabase.from("posts").insert({
        id: postId,
        user_id: session.user.id,
        media_url: mediaUrl,
        media_type: (videoFile || externalVideoUrl) ? "video" : "image",
        caption: caption.trim(),
      });
      if (insertError) throw insertError;
      await refreshFeed();
      setIsCreateOpen(false);
    } catch (error) {
      console.error("Could not publish post", error);
      if (mediaPath) await supabase.storage.from("social-media").remove([mediaPath]);
      alert(error instanceof Error ? error.message : "Post could not be published. Please try again.");
    }
  };

  const handleOpenChat = async (username: string) => {
    if (!session?.user?.id || !username) return;
    const existing = conversations.find(c => c.user.username === username && c.status === "accepted");
    if (existing) setActiveConversationId(existing.id);
    else {
      const { data: target, error: targetError } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
      if (targetError || !target?.id) { alert("این کاربر پیدا نشد."); return; }
      const { data: conversationId, error: createError } = await supabase.rpc("create_conversation", { other_user: target.id });
      if (createError || !conversationId) { alert(createError?.message || "شروع گفتگو ممکن نشد."); return; }
      const { data: createdConversation, error: statusError } = await supabase.from("conversations").select("status,requested_by").eq("id", conversationId).maybeSingle();
      if (statusError) { alert("وضعیت گفتگو بررسی نشد: " + statusError.message); return; }
      await refreshConversations();
      if (createdConversation?.status === "pending") {
        setActiveConversationId(null);
        setViewingUser(null);
        setActiveTab('inbox');
        return;
      }
      setActiveConversationId(conversationId);
    }
    setViewingUser(null);
    setActiveTab('inbox');
  };

  const handleRespondMessageRequest = async (conversationId: string, accept: boolean) => {
    const { error } = await supabase.rpc("respond_message_request", {
      target_conversation: conversationId,
      accept_request: accept,
    });
    if (error) {
      console.error("Respond to message request failed", error);
      alert(error.message || "به‌روزرسانی درخواست پیام انجام نشد.");
      return;
    }

    if (!accept) {
      await refreshConversations();
      return;
    }

    const { data: updatedConversation, error: verifyError } = await supabase
      .from("conversations")
      .select("id,status")
      .eq("id", conversationId)
      .maybeSingle();

    if (verifyError || updatedConversation?.status !== "accepted") {
      console.error("Accepted conversation could not be verified", verifyError, updatedConversation);
      alert(verifyError?.message || "درخواست پذیرفته شد، اما وضعیت گفتگو هنوز تأیید نشده است. Inbox را دوباره بارگذاری کن.");
      await refreshConversations();
      return;
    }

    await refreshConversations();
    setActiveTab("inbox");
    setActiveConversationId(conversationId);
  };

  const handleSharePostToConversation = async (username: string) => {
    const post = sharePostDraft, senderId = session?.user?.id;
    if (!post || !senderId || !username || post.isDemo) { alert("This content cannot be shared."); return; }
    let conversation = conversations.find(item => item.user.username === username && item.status === "accepted");
    let conversationId = conversation?.id;
    if (!conversationId) {
      const { data: target, error: targetError } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
      if (targetError || !target?.id) { alert("This account could not be found."); return; }
      const { data: createdId, error: createError } = await supabase.rpc("create_conversation", { other_user: target.id });
      if (createError || !createdId) { alert(createError?.message || "Could not start this conversation."); return; }
      const { data: created, error: statusError } = await supabase.from("conversations").select("id,status").eq("id", createdId).maybeSingle();
      if (statusError || created?.status !== "accepted") {
        await refreshConversations();
        alert(statusError?.message || "This person must accept the message request before receiving shared content.");
        return;
      }
      conversationId = created.id;
    }
    const mediaUrl = post.videoUrl || post.image;
    if (!mediaUrl || !/^https?:\/\//i.test(mediaUrl)) { alert("This post has no shareable media."); return; }
    const shareSnapshot = {
      postId: String(post.id),
      creator: String(post.user || "Member").replace(/^@/, ""),
      mediaUrl,
      mediaType: post.isReel || post.videoUrl ? "video" : "image",
      caption: post.caption || "",
    };
    const body = "MSPOST:" + JSON.stringify(shareSnapshot);
    const { error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: senderId, body });
    if (error) { console.error("Post share failed", error); alert(error.message || "Could not share this post."); return; }
    setSharePostDraft(null);
    await refreshConversations();
    setActiveTab("inbox");
    setActiveConversationId(conversationId);
  };

  const handleSendChatMedia = async (file: File | Blob, type: "image" | "audio") => {
    const conversationId = activeConversationId, senderId = session?.user?.id;
    if (!conversationId || !senderId) return;
    if (file.size > 12 * 1024 * 1024) { window.alert("حجم فایل باید کمتر از ۱۲ مگابایت باشد."); return; }
    const ext = type === "image" ? ((file as File).name?.split(".").pop() || "jpg") : "webm";
    const path = `${conversationId}/${senderId}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await supabase.storage.from("chat-media").upload(path, file, { contentType: file.type || (type === "audio" ? "audio/webm" : "image/jpeg") });
    if (uploadError) { console.error("Chat media upload failed", uploadError); window.alert("آپلود فایل انجام نشد: " + uploadError.message); return; }
    const body = "MSMEDIA:" + JSON.stringify({ type, path });
    const { data: saved, error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: senderId, body }).select("id,created_at").single();
    if (error || !saved) { console.error("Chat media message failed", error); window.alert(error?.message || "ارسال فایل انجام نشد."); return; }
    const { data: signed } = await supabase.storage.from("chat-media").createSignedUrl(path, 3600);
    setConversations(current => current.map(c => c.id === conversationId ? { ...c, messages: [...c.messages, { id: saved.id, text: "", senderId, timestamp: new Date(saved.created_at), mediaType: type, mediaUrl: signed?.signedUrl }] } : c));
    void refreshConversations();
  };

  const handleSendMessage = async (text: string) => {
    const body = text.trim();
    const conversationId = activeConversationId;
    const senderId = session?.user?.id;
    if (!conversationId || !senderId || !body) return;

    const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const optimisticMessage = {
      id: optimisticId,
      text: body,
      senderId,
      timestamp: new Date(),
    };

    setConversations((current) => current.map((conversation) =>
      conversation.id === conversationId
        ? { ...conversation, messages: [...conversation.messages, optimisticMessage] }
        : conversation
    ));

    const { data: savedMessage, error } = await supabase
      .from("messages")
      .insert({ conversation_id: conversationId, sender_id: senderId, body })
      .select("id,conversation_id,sender_id,body,created_at")
      .single();

    if (error || !savedMessage) {
      console.error("Message send failed", error);
      setConversations((current) => current.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, messages: conversation.messages.filter((message) => message.id !== optimisticId) }
          : conversation
      ));
      alert(error?.message || "ارسال پیام انجام نشد.");
      return;
    }

    const confirmedMessage = {
      id: savedMessage.id,
      text: savedMessage.body,
      senderId: savedMessage.sender_id,
      timestamp: new Date(savedMessage.created_at),
    };

    setConversations((current) => current.map((conversation) =>
      conversation.id === conversationId
        ? { ...conversation, messages: [...conversation.messages.filter((message) => message.id !== optimisticId), confirmedMessage] }
        : conversation
    ));

    void refreshConversations();
  };

  // Render content based on tab
  const renderContent = () => {
    switch(activeTab) {
        case 'home': return <HomeView stories={stories} onAddStory={handleAddStory} posts={posts} savedPostIds={savedPostIds} onToggleSave={handleToggleSave} following={following} onToggleFollow={handleToggleFollow} currentUsername={userProfile.username} onDeletePost={handleDeletePost} onDeleteStory={handleDeleteStory} onOpenUser={setViewingUser} onStoryReply={handleStoryReply} likedStoryIds={likedStoryIds} onToggleStoryLike={handleToggleStoryLike} onViewStory={handleViewStory} onLike={handleLikeNotification} onSharePost={setSharePostDraft} onOpenNotifications={() => setActiveTab('notifications')} onOpenInbox={() => setActiveTab('inbox')} unreadNotifications={unreadNotifications} unreadMessages={conversations.reduce((total, conversation) => total + (conversation.unreadCount || 0), 0)} />;
        case 'reels': return <ReelsView posts={posts} currentUsername={userProfile.username} following={following} onToggleFollow={handleToggleFollow} onOpenUser={setViewingUser} onLike={handleLikeNotification} onExplore={() => setActiveTab('search')} onSharePost={setSharePostDraft} />;
        case 'search': return <ExploreView savedPostIds={savedPostIds} onToggleSave={handleToggleSave} following={following} onToggleFollow={handleToggleFollow} currentUsername={userProfile.username} onDeletePost={handleDeletePost} onOpenUser={setViewingUser} onSharePost={setSharePostDraft} />;
        case 'notifications': return <NotificationsView userId={session?.user?.id || ''} onBack={() => setActiveTab('home')} onOpenUser={(username) => { setActiveTab('home'); setViewingUser(username); }} onUnreadChange={setUnreadNotifications} />;
        case 'inbox': return (
           <InboxView
             conversations={conversations}
             onSelectConversation={setActiveConversationId}
             onStartConversation={handleOpenChat}
             onRespondMessageRequest={handleRespondMessageRequest}
             currentUserId={session?.user?.id || ""}
           />
        );
        case 'profile': return (
            <ProfileView 
                profile={userProfile} 
                onEditProfile={() => setIsEditProfileOpen(true)}
                onOpenSettings={() => setActiveTab('settings')}
                posts={posts}
                onCreatePost={() => setIsCreateOpen(true)}
                following={following}
                userId={session?.user?.id || ""}
                onToggleFollow={handleToggleFollow}
            />
        );
        case 'settings': return <SettingsDashboard currentEmail={session?.user?.email || ""} onSignOut={async () => { const { error } = await supabase.auth.signOut({ scope: "local" }); if (error) console.error("Sign out failed", error); }} />;
        default: return <HomeView stories={stories} onAddStory={handleAddStory} posts={posts} savedPostIds={savedPostIds} onToggleSave={handleToggleSave} following={following} onToggleFollow={handleToggleFollow} currentUsername={userProfile.username} onDeletePost={handleDeletePost} onDeleteStory={handleDeleteStory} onOpenUser={setViewingUser} onStoryReply={handleStoryReply} likedStoryIds={likedStoryIds} onToggleStoryLike={handleToggleStoryLike} onViewStory={handleViewStory} onLike={handleLikeNotification} onSharePost={setSharePostDraft} onOpenNotifications={() => setActiveTab('notifications')} onOpenInbox={() => setActiveTab('inbox')} unreadNotifications={unreadNotifications} unreadMessages={conversations.reduce((total, conversation) => total + (conversation.unreadCount || 0), 0)} />;
    }
  };

  if (authLoading) return <div className="min-h-screen bg-[#070707] flex items-center justify-center text-[#d4b98c] text-sm">Loading My Social...</div>;
  if (!session) return <AuthScreen />;

  return (
    <div className={`app-shell min-h-screen bg-background text-white font-sans selection:bg-gold/30 selection:text-white ${activeTab === 'reels' ? 'overflow-visible' : 'overflow-hidden'}`}>
      <style>{`
        :root { --ms-radius: 22px; --ms-shadow: 0 12px 34px rgba(35,29,20,.055); --ms-surface: #fff; --ms-line: #e9e4da; }
        html[data-ms-theme="light"] body { background: #fff !important; color: #202020 !important; }
        html[data-ms-theme="light"] .app-shell { min-height: 100dvh; color: #202020 !important; background: #fff !important; }
        html[data-ms-theme="light"] .app-shell .text-white { color: #24221e !important; }
        html[data-ms-theme="light"] .app-shell .text-zinc-200, html[data-ms-theme="light"] .app-shell .text-zinc-300 { color: #514d45 !important; }
        html[data-ms-theme="light"] .app-shell .text-zinc-400, html[data-ms-theme="light"] .app-shell .text-gray-400 { color: #817b70 !important; }
        html[data-ms-theme="light"] .app-shell [class*="border-white/"] { border-color: #e8e3d9 !important; }
        html[data-ms-theme="light"] .app-shell [class*="bg-white/"] { background-color: rgba(255,255,255,.78) !important; }
        html[data-ms-theme="light"] .app-shell [class*="hover:bg-white/"]:hover { background-color: #f5f5f5 !important; }
        html[data-ms-theme="light"] .app-shell [class*="bg-[#080808]"], html[data-ms-theme="light"] .app-shell [class*="bg-[#0c0c0c]"], html[data-ms-theme="light"] .app-shell [class*="bg-zinc-950"] { background-color: #fff !important; }
        html[data-ms-theme="light"] .app-shell input:not([type="checkbox"]), html[data-ms-theme="light"] .app-shell textarea, html[data-ms-theme="light"] .app-shell select { color: #29261f; }
        html[data-ms-theme="light"] .app-shell input::placeholder, html[data-ms-theme="light"] .app-shell textarea::placeholder { color: #a19a8e; }
        html[data-ms-theme="light"] .app-shell button { -webkit-tap-highlight-color: transparent; }
        html[data-ms-theme="light"] .app-shell button:focus-visible, html[data-ms-theme="light"] .app-shell a:focus-visible, html[data-ms-theme="light"] .app-shell input:focus-visible { outline: 2px solid var(--ms-accent, #c8a878); outline-offset: 3px; }
        .app-shell button, .app-shell a { transition-timing-function: cubic-bezier(.2,.8,.2,1); }
        .home-welcome, .explore-hero { background: linear-gradient(135deg, rgba(28,25,20,.96), rgba(13,13,13,.96) 58%, rgba(32,27,19,.9)); box-shadow: 0 12px 34px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.035); }
        .explore-header { background: linear-gradient(180deg, rgba(8,8,8,.97), rgba(8,8,8,.88) 78%, rgba(8,8,8,0)); backdrop-filter: blur(22px); }
        .explore-tile { isolation: isolate; transform: translateZ(0); }
        .explore-tile img { display: block; }
        .home-screen .home-top { background: transparent; }
        /* Feed cards stay dark in both themes: keep action contrast consistent. */
        html[data-ms-theme="light"] .app-shell .post-card .post-username { color: #fff !important; }
        html[data-ms-theme="light"] .app-shell .post-card .post-like-icon { color: #fff !important; }
        html[data-ms-theme="light"] .app-shell .post-card .post-like-icon.text-gold { color: #d4b16f !important; fill: #d4b16f !important; }
        html[data-ms-theme="light"] .app-shell .post-card .post-likes-count { color: #fff !important; }
        .stories-rail { scrollbar-width: none; }
        .stories-rail::-webkit-scrollbar { display: none; }
        html[data-ms-theme="light"] .stories-rail .text-zinc-400 { color:#777 !important; }
        html[data-ms-theme="light"] .home-welcome, html[data-ms-theme="light"] .explore-hero { background: #fff; border-color: #eeeeee; box-shadow: 0 8px 24px rgba(0,0,0,.035); }
        html[data-ms-theme="light"] .explore-header { background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(255,255,255,.94) 78%, rgba(255,255,255,0)); }
        @media (min-width: 768px) { .home-screen, .explore-header { max-width: 980px; margin-left: auto; margin-right: auto; } .home-screen .home-top { padding-top: 20px; } }
        .app-nav-dock { padding-left: max(12px, env(safe-area-inset-left)); padding-right: max(12px, env(safe-area-inset-right)); box-shadow: none !important; }
        .app-nav-dock nav { --nav-dock-bg: #fff; background: #fff !important; border: 1px solid #ececec !important; box-shadow: 0 12px 36px rgba(20,20,20,.10) !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
        .app-nav-dock button { color: #17191d !important; } .app-nav-dock button[aria-label="Create post"] { color: #fff !important; }
        html[data-ms-theme="light"] .app-nav-dock nav { --nav-dock-bg: #fff; background: #fff !important; border-color: #ececec !important; box-shadow: 0 12px 36px rgba(20,20,20,.10) !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
        html[data-ms-theme="light"] .app-nav-dock button { color: #17191d !important; } html[data-ms-theme="light"] .app-nav-dock button[aria-label="Create post"] { color: #fff !important; }
        .app-nav-dock button svg { transition: transform .18s ease, opacity .18s ease; }
        .app-nav-dock button:active svg { transform: scale(.92); }
        @media (min-width: 768px) { .app-shell { padding-bottom: 24px; } }
        @media (min-width: 768px) { .app-shell { padding-bottom: 24px; } .app-nav-dock ul { height: 58px !important; max-width: 560px !important; } }

        .reels-screen {
          display: flex !important;
          flex-direction: column;
          height: auto !important;
          min-height: 0;
          overflow-y: scroll !important;
          overflow-x: hidden;
          -webkit-overflow-scrolling: touch;
          overscroll-behavior-y: contain;
          touch-action: pan-y;
          scroll-snap-type: y mandatory;
          scrollbar-width: none;
          padding-bottom: env(safe-area-inset-bottom);
        }
        .reels-screen::-webkit-scrollbar { display: none; }
        .reels-topbar { background: linear-gradient(180deg, rgba(0,0,0,.82), rgba(0,0,0,0)); }
        .reel-slide {
          height: calc(100dvh - 58px);
          min-height: calc(100dvh - 58px);
          flex: 0 0 calc(100dvh - 58px) !important;
          scroll-snap-align: start;
          scroll-snap-stop: always;
        }
        .inbox-screen, .profile-screen { max-width: 640px; margin-inline: auto; }
        /* The account profile is a deliberate dark luxury surface in both app themes.
           Keep global light-theme readability overrides from washing out its palette. */
        .profile-screen {
          background: #070707 !important;
          color: #f8f7f4 !important;
          min-height: 100dvh;
          box-shadow: 0 0 0 100vmax #070707;
          isolation: isolate;
        }
        html[data-ms-theme="light"] .app-shell .profile-screen .text-white,
        html[data-ms-theme="light"] .app-shell .profile-screen .text-zinc-100 { color: #f8f7f4 !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen .text-zinc-200 { color: #e4e4e7 !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen .text-zinc-300 { color: #d4d4d8 !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen .text-zinc-400 { color: #a1a1aa !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen .text-zinc-500 { color: #85858e !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen .text-zinc-600 { color: #71717a !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen [class*="border-white/"] { border-color: rgba(255,255,255,.14) !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen [class*="bg-white/"] { background-color: rgba(255,255,255,.025) !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen [class*="hover:bg-white/"]:hover { background-color: rgba(255,255,255,.07) !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen [class*="bg-[#070707]"],
        html[data-ms-theme="light"] .app-shell .profile-screen [class*="bg-[#101010]"],
        html[data-ms-theme="light"] .app-shell .profile-screen [class*="bg-[#171717]"] { background-color: #070707 !important; }
        html[data-ms-theme="light"] .app-shell .profile-screen input,
        html[data-ms-theme="light"] .app-shell .profile-screen textarea { color: #f8f7f4 !important; }
        @media (prefers-reduced-motion: reduce) { .app-shell *, .app-shell *::before, .app-shell *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; scroll-behavior: auto !important; transition-duration: .01ms !important; } }
      `}</style>
      <AnimatePresence mode="wait">
        <motion.div 
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
        >
            {renderContent()}
        </motion.div>
      </AnimatePresence>

      {viewingUser && (
        <UserProfileModal
          username={viewingUser}
          posts={posts}
          following={following}
          currentUsername={userProfile.username}
          onToggleFollow={handleToggleFollow}
          onMessage={handleOpenChat}
          onClose={() => setViewingUser(null)}
        />
      )}
      <NavBar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        onOpenCreate={() => setIsCreateOpen(true)}
         unreadNotifications={unreadNotifications} 
      />

      {/* Overlays */}
      <AnimatePresence>
        {activeConversationId && conversations.some(c => c.id === activeConversationId && c.status === "accepted") && (
          <ChatDetail 
             key="chat-detail"
             conversation={conversations.find(c => c.id === activeConversationId)!}
              currentUserId={session?.user?.id || ""}
             onBack={() => setActiveConversationId(null)}
             onSend={handleSendMessage}
             onSendMedia={handleSendChatMedia}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>{sharePostDraft && <SharePostDialog post={sharePostDraft} currentUserId={session?.user?.id || ""} onClose={() => setSharePostDraft(null)} onShare={handleSharePostToConversation} />}</AnimatePresence>
      <CreateModal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} onShare={handleCreatePost} />
      
      <EditProfileModal 
        isOpen={isEditProfileOpen} 
        onClose={() => setIsEditProfileOpen(false)} 
        profile={userProfile}
        onSave={handleUpdateProfile}
      />
    </div>
  );
};

// Safety net: one broken screen must never turn the whole app white.
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("App crashed", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-8 text-center">
        <p className="font-script text-3xl mb-3">My Social</p>
        <p className="text-sm text-zinc-400 mb-6">Something went wrong. Your data is safe.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-10 px-6 rounded-full bg-gold text-black text-[12px] uppercase tracking-[0.16em] font-medium"
        >
          Reload
        </button>
      </div>
    );
  }
}

// Bump DATA_VERSION only when the shape of saved data changes, and add a migration here.
const DATA_VERSION = 1;
try {
  const savedVersion = Number(localStorage.getItem("mysocial_data_version") || "0");
  if (savedVersion < DATA_VERSION) {
    localStorage.setItem("mysocial_data_version", String(DATA_VERSION));
  }
} catch (e) {
  console.error("Storage unavailable", e);
}

const root = createRoot(document.getElementById("root")!);
root.render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

export default App;
