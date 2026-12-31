import { AVATAR_PRESETS } from '@quiz-platform/shared';

const PRESET_MAP = new Map(AVATAR_PRESETS.map((p) => [p.id, p]));

/**
 * 16 hand-crafted cel-shaded character portraits with distinct personalities
 * (zero OS emojis, zero generic dashboard icons).
 */
function CharacterPortrait({ id }: { id: string }) {
  switch (id) {
    case 'shield': // Cool Shades — laid-back sunglasses character
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          {/* Shoulders */}
          <path d="M12 62C14 50 22 46 32 46C42 46 50 50 52 62" fill="#1D4ED8" stroke="#18181B" strokeWidth="2.8" />
          {/* Swept Hair Back */}
          <path d="M16 30C15 16 23 10 34 10C44 10 50 17 48 30Z" fill="#18181B" />
          {/* Head */}
          <circle cx="32" cy="32" r="15" fill="#FDBA8C" stroke="#18181B" strokeWidth="2.8" />
          {/* Hair Swoop Front */}
          <path d="M16 26C19 14 34 11 45 17C49 20 49 26 47 28C41 21 26 21 16 26Z" fill="#18181B" />
          {/* Aviator Shades */}
          <rect x="19" y="26" width="11.5" height="8" rx="3" fill="#0F172A" stroke="#18181B" strokeWidth="2.2" />
          <rect x="33.5" y="26" width="11.5" height="8" rx="3" fill="#0F172A" stroke="#18181B" strokeWidth="2.2" />
          <path d="M30.5 29H33.5" stroke="#18181B" strokeWidth="2.4" />
          <path d="M21.5 28.5L24.5 31.5M36 28.5L39 31.5" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" />
          {/* Confident Smirk */}
          <path d="M28 39.5C31.5 41 36 40 38 37.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'bolt': // Hyper Punk — spiky electric hair + headband
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 50 22 46 32 46C42 46 50 50 52 62" fill="#18181B" stroke="#18181B" strokeWidth="2.8" />
          {/* Spiky Hair */}
          <path
            d="M15 29L11 18L21 20L24 7L32 16L41 6L43 19L53 16L48 29Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="33" r="14.5" fill="#FED7AA" stroke="#18181B" strokeWidth="2.8" />
          {/* Crimson Headband */}
          <path d="M18 27C24 24 40 24 46 27V22.5C40 19.5 24 19.5 18 22.5V27Z" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          {/* Hyped Wide Eyes */}
          <circle cx="26" cy="32.5" r="3" fill="#18181B" />
          <circle cx="38" cy="32.5" r="3" fill="#18181B" />
          <circle cx="27" cy="31.5" r="1" fill="#FFFFFF" />
          <circle cx="39" cy="31.5" r="1" fill="#FFFFFF" />
          {/* Big Hyped Open Grin */}
          <path d="M25 38.5H39C39 43 35.8 45.5 32 45.5C28.2 45.5 25 43 25 38.5Z" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M27.5 39.5H36.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'compass': // Astro Kid — space helmet bubble visor
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M10 62C13 49 21 45 32 45C43 45 51 49 54 62" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.8" />
          <rect x="26" y="51" width="12" height="7" rx="2" fill="#FF4D2D" stroke="#18181B" strokeWidth="2" />
          {/* Space Helmet */}
          <circle cx="32" cy="30" r="19" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.8" />
          {/* Visor */}
          <rect x="17" y="18" width="30" height="22" rx="11" fill="#0F172A" stroke="#18181B" strokeWidth="2.4" />
          {/* Starry Eyes */}
          <circle cx="26" cy="29" r="3.2" fill="#38BDF8" />
          <circle cx="38" cy="29" r="3.2" fill="#38BDF8" />
          <circle cx="27.2" cy="27.8" r="1.1" fill="#FFFFFF" />
          <circle cx="39.2" cy="27.8" r="1.1" fill="#FFFFFF" />
          {/* Visor Glare */}
          <path d="M21 22.5C23 20.5 26 20 29 20" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
          <path d="M29 34.5C30.8 36 33.2 36 35 34.5" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'crown': // Royal Boss — crown, monocle & mustache
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M11 62C14 50 22 47 32 47C42 47 50 50 53 62" fill="#7C2D12" stroke="#18181B" strokeWidth="2.8" />
          <circle cx="32" cy="35" r="14.5" fill="#FDE68A" stroke="#18181B" strokeWidth="2.8" />
          {/* Crown */}
          <path
            d="M19 23L21 10L28 16L32 8L36 16L43 10L45 23H19Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="18" r="2.2" fill="#FF4D2D" />
          {/* Monocle & Eyes */}
          <circle cx="26.5" cy="33" r="2.4" fill="#18181B" />
          <circle cx="38" cy="33" r="5" fill="#BAE6FD" fillOpacity="0.45" stroke="#F59E0B" strokeWidth="2.2" />
          <circle cx="38" cy="33" r="2.2" fill="#18181B" />
          {/* Handlebar Mustache */}
          <path
            d="M21 40.5C24 38 29 38.5 32 40.5C35 38.5 40 38 43 40.5C40 43.5 35.5 43.5 32 41.8C28.5 43.5 24 43.5 21 40.5Z"
            fill="#451A03"
            stroke="#18181B"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'flame': // Blaze Fox — cheeky fox with ninja bandana
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M13 62C15 51 22 48 32 48C42 48 49 51 51 62" fill="#18181B" stroke="#18181B" strokeWidth="2.6" />
          {/* Fox Head + Ears */}
          <path
            d="M14 14L24 21L32 19L40 21L50 14L47 36L32 48L17 36L14 14Z"
            fill="#FF5A26"
            stroke="#18181B"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M17.5 18L22 22L19 26L17.5 18Z" fill="#18181B" />
          <path d="M46.5 18L42 22L45 26L46.5 18Z" fill="#18181B" />
          {/* White Cheeks */}
          <path d="M17.5 35.5L26 33L32 47.5L38 33L46.5 35.5L32 48L17.5 35.5Z" fill="#FFFBF5" />
          {/* Sly Eyes */}
          <path d="M22 30.5L28 32L22.5 33.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M42 30.5L36 32L41.5 33.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* Nose & Grin */}
          <path d="M29.5 38.5H34.5L32 41.5L29.5 38.5Z" fill="#18181B" />
        </svg>
      );

    case 'gem': // Chill Froggo — frog with yellow bucket hat
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 51 22 48 32 48C42 48 50 51 52 62" fill="#0D9488" stroke="#18181B" strokeWidth="2.8" />
          {/* Frog Head */}
          <ellipse cx="32" cy="36" rx="17" ry="13" fill="#4ADE80" stroke="#18181B" strokeWidth="2.8" />
          {/* Frog Eye Bumps */}
          <circle cx="22" cy="24" r="6" fill="#4ADE80" stroke="#18181B" strokeWidth="2.6" />
          <circle cx="42" cy="24" r="6" fill="#4ADE80" stroke="#18181B" strokeWidth="2.6" />
          {/* Yellow Bucket Hat */}
          <path d="M17 21C19 11 45 11 47 21H17Z" fill="#FACC15" stroke="#18181B" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M11 22.5C19 19 45 19 53 22.5" stroke="#18181B" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M12 22.5C20 19.5 44 19.5 52 22.5" stroke="#FACC15" strokeWidth="2.4" strokeLinecap="round" />
          {/* Chill Eyes & Rosy Cheeks */}
          <path d="M19.5 26.5H24.5M39.5 26.5H44.5" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="20" cy="37" r="3" fill="#FDA4AF" opacity="0.7" />
          <circle cx="44" cy="37" r="3" fill="#FDA4AF" opacity="0.7" />
          <path d="M24 38.5C27.5 42 36.5 42 40 38.5" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'rocket': // Turbo Cat — racer cat with goggles
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 51 22 47 32 47C42 47 50 51 52 62" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.8" />
          {/* Cat Head */}
          <path
            d="M15 14L24 20H40L49 14V35C49 43 41.5 48 32 48C22.5 48 15 43 15 35V14Z"
            fill="#FB923C"
            stroke="#18181B"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Forehead Racing Goggles */}
          <rect x="17" y="21" width="13" height="8" rx="4" fill="#38BDF8" stroke="#18181B" strokeWidth="2.3" />
          <rect x="34" y="21" width="13" height="8" rx="4" fill="#38BDF8" stroke="#18181B" strokeWidth="2.3" />
          <path d="M30 25H34" stroke="#18181B" strokeWidth="2.5" />
          {/* Happy Eyes */}
          <circle cx="24" cy="35" r="2.6" fill="#18181B" />
          <circle cx="40" cy="35" r="2.6" fill="#18181B" />
          {/* Cat Mouth */}
          <path d="M29.5 39H34.5L32 41.5L29.5 39Z" fill="#FF4D2D" />
          <path d="M27.5 42C29 44 31 43.5 32 41.5C33 43.5 35 44 36.5 42" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
          {/* Whiskers */}
          <path d="M10 35H16M10 39H16M48 35H54M48 39H54" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'target': // Nerd Genius — curly puff hair + big round glasses
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 50 22 46 32 46C42 46 50 50 52 62" fill="#EC4899" stroke="#18181B" strokeWidth="2.8" />
          {/* Curly Puff Hair */}
          <circle cx="21" cy="18" r="8" fill="#3F271E" stroke="#18181B" strokeWidth="2.4" />
          <circle cx="32" cy="14" r="9" fill="#3F271E" stroke="#18181B" strokeWidth="2.4" />
          <circle cx="43" cy="18" r="8" fill="#3F271E" stroke="#18181B" strokeWidth="2.4" />
          {/* Face */}
          <circle cx="32" cy="33" r="14" fill="#FDBA8C" stroke="#18181B" strokeWidth="2.8" />
          {/* Big Round Glasses */}
          <circle cx="25.5" cy="32.5" r="6" fill="#FFFFFF" fillOpacity="0.65" stroke="#1D4ED8" strokeWidth="2.6" />
          <circle cx="38.5" cy="32.5" r="6" fill="#FFFFFF" fillOpacity="0.65" stroke="#1D4ED8" strokeWidth="2.6" />
          <path d="M31.5 32.5H32.5" stroke="#1D4ED8" strokeWidth="2.6" />
          <circle cx="25.5" cy="32.5" r="2.2" fill="#18181B" />
          <circle cx="38.5" cy="32.5" r="2.2" fill="#18181B" />
          {/* Excited Smile */}
          <path d="M27.5 40.5C30 43.2 34 43.2 36.5 40.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'cpu': // Bleep Bot — retro robot with headphones & happy eyes
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M14 62C16 52 22 49 32 49C42 49 48 52 50 62" fill="#6366F1" stroke="#18181B" strokeWidth="2.8" />
          {/* Headphones Band */}
          <path d="M13 33V27C13 16 21 9 32 9C43 9 51 16 51 27V33" stroke="#14B8A6" strokeWidth="4.5" strokeLinecap="round" />
          <rect x="8.5" y="27" width="6.5" height="13" rx="3" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          <rect x="49" y="27" width="6.5" height="13" rx="3" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          {/* Robot Head */}
          <rect x="15" y="18" width="34" height="29" rx="9" fill="#E2E8F0" stroke="#18181B" strokeWidth="2.8" />
          {/* Screen */}
          <rect x="20" y="23.5" width="24" height="15" rx="5" fill="#18181B" />
          {/* Happy Arcade Screen Eyes ^ ^ */}
          <path d="M24 31.5L26.5 28.5L29 31.5" stroke="#4ADE80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M35 31.5L37.5 28.5L40 31.5" stroke="#4ADE80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M29 35C30.8 36.4 33.2 36.4 35 35" stroke="#4ADE80" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'atom': // Mad Scientist — wild fluffy hair + thick lime goggles
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 50 22 46 32 46C42 46 50 50 52 62" fill="#FFFFFF" stroke="#18181B" strokeWidth="2.8" />
          {/* Wild Einstein Hair */}
          <path
            d="M11 33C7 25 11 16 18 16C18 10 26 7 32 11C38 7 46 10 46 16C53 16 57 25 53 33Z"
            fill="#F1F5F9"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="34" r="14" fill="#FDE68A" stroke="#18181B" strokeWidth="2.8" />
          {/* Thick Lab Goggles */}
          <circle cx="25.5" cy="32" r="6" fill="#A7F3D0" stroke="#18181B" strokeWidth="2.6" />
          <circle cx="38.5" cy="32" r="6" fill="#A7F3D0" stroke="#18181B" strokeWidth="2.6" />
          <circle cx="25.5" cy="32" r="2.2" fill="#18181B" />
          <circle cx="38.5" cy="32" r="3" fill="#18181B" />
          {/* Mischievous Zigzag Grin */}
          <path d="M25.5 41C29 44 35 44 38.5 40.5" stroke="#18181B" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'feather': // Cozy Bear — bear with tangerine knit beanie
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 51 22 48 32 48C42 48 50 51 52 62" fill="#0F766E" stroke="#18181B" strokeWidth="2.8" />
          {/* Bear Ears */}
          <circle cx="18" cy="24" r="6.5" fill="#B45309" stroke="#18181B" strokeWidth="2.6" />
          <circle cx="46" cy="24" r="6.5" fill="#B45309" stroke="#18181B" strokeWidth="2.6" />
          {/* Bear Face */}
          <circle cx="32" cy="35" r="15" fill="#B45309" stroke="#18181B" strokeWidth="2.8" />
          {/* Snout */}
          <ellipse cx="32" cy="39" rx="7.5" ry="5.5" fill="#FDE68A" />
          {/* Knit Beanie */}
          <path d="M18 25C19 13 45 13 46 25H18Z" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="32" cy="11" r="4" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
          <rect x="16" y="23" width="32" height="5.5" rx="2.5" fill="#FACC15" stroke="#18181B" strokeWidth="2.4" />
          {/* Eyes & Nose */}
          <circle cx="25.5" cy="33.5" r="2.3" fill="#18181B" />
          <circle cx="38.5" cy="33.5" r="2.3" fill="#18181B" />
          <ellipse cx="32" cy="37.2" rx="2.8" ry="2" fill="#18181B" />
          <path d="M29.5 41C31 42.3 33 42.3 34.5 41" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'anchor': // Pirate Capn — bandana, eyepatch & gold earring
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M11 62C14 50 22 47 32 47C42 47 50 50 53 62" fill="#18181B" stroke="#18181B" strokeWidth="2.8" />
          <circle cx="32" cy="34" r="14.5" fill="#FDBA8C" stroke="#18181B" strokeWidth="2.8" />
          {/* Gold Earring */}
          <circle cx="16.5" cy="36" r="3" stroke="#FACC15" strokeWidth="2.4" />
          {/* Pirate Bandana */}
          <path d="M17 27C18 14 46 14 47 27H17Z" fill="#E11D48" stroke="#18181B" strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="32" cy="21" r="2.5" fill="#FFFBF5" />
          {/* Eyepatch */}
          <path d="M18 28L46 35" stroke="#18181B" strokeWidth="2.4" />
          <path d="M21 29H31V34C31 36.8 28.8 38.5 26 38.5C23.2 38.5 21 36.8 21 34V29Z" fill="#18181B" />
          {/* Good Eye */}
          <circle cx="38.5" cy="33" r="2.5" fill="#18181B" />
          {/* Bold Pirate Grin */}
          <path d="M26 41.5H38C37 45 34.8 46 32 46C29.2 46 27 45 26 41.5Z" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
        </svg>
      );

    case 'hexagon': // Shadow Ninja — wrapped mask + fierce eyes
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 50 22 46 32 46C42 46 50 50 52 62" fill="#1E293B" stroke="#18181B" strokeWidth="2.8" />
          {/* Ninja Hood */}
          <circle cx="32" cy="32" r="16" fill="#1E293B" stroke="#18181B" strokeWidth="2.8" />
          {/* Headband + Knot Tail */}
          <path d="M46 24L55 21L53 28L46 27" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="16" y="21.5" width="32" height="5.5" rx="2" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          {/* Eye Opening */}
          <rect x="19" y="28" width="26" height="10" rx="5" fill="#FED7AA" stroke="#18181B" strokeWidth="2.2" />
          {/* Focused Eyes */}
          <path d="M23 32L28 33.5M41 32L36 33.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="26" cy="34.2" r="2" fill="#18181B" />
          <circle cx="38" cy="34.2" r="2" fill="#18181B" />
        </svg>
      );

    case 'star': // Pop Star — twin hair buns + star sunglasses
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M12 62C14 50 22 46 32 46C42 46 50 50 52 62" fill="#EC4899" stroke="#18181B" strokeWidth="2.8" />
          {/* Twin Hair Buns */}
          <circle cx="17" cy="18" r="7.5" fill="#18181B" />
          <circle cx="47" cy="18" r="7.5" fill="#18181B" />
          <circle cx="32" cy="33" r="14.5" fill="#FDE68A" stroke="#18181B" strokeWidth="2.8" />
          {/* Bangs */}
          <path d="M18 27C21 17 43 17 46 27C40 23 24 23 18 27Z" fill="#18181B" />
          {/* Star Sunglasses */}
          <path
            d="M25 25L27 29.2L31.5 29.8L28.2 33L29 37.5L25 35.3L21 37.5L21.8 33L18.5 29.8L23 29.2L25 25Z"
            fill="#FF4D2D"
            stroke="#18181B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M39 25L41 29.2L45.5 29.8L42.2 33L43 37.5L39 35.3L35 37.5L35.8 33L32.5 29.8L37 29.2L39 25Z"
            fill="#FF4D2D"
            stroke="#18181B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Joyful Smile */}
          <path d="M27.5 40.5C30 43.5 34 43.5 36.5 40.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'orbit': // Alien Buddy — 3-eyed cheerful teal alien with antennae
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          <path d="M13 62C15 51 22 48 32 48C42 48 49 51 51 62" fill="#2563EB" stroke="#18181B" strokeWidth="2.8" />
          {/* Antennae */}
          <path d="M24 20L19 11M40 20L45 11" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="19" cy="10" r="3.5" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="45" cy="10" r="3.5" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
          {/* Alien Head */}
          <ellipse cx="32" cy="34" rx="16.5" ry="14" fill="#2DD4BF" stroke="#18181B" strokeWidth="2.8" />
          {/* Three Expressive Eyes */}
          <circle cx="22.5" cy="32.5" r="3.6" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          <circle cx="32" cy="27.5" r="3.8" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          <circle cx="41.5" cy="32.5" r="3.6" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          <circle cx="22.5" cy="32.5" r="1.7" fill="#18181B" />
          <circle cx="32" cy="27.5" r="1.8" fill="#18181B" />
          <circle cx="41.5" cy="32.5" r="1.7" fill="#18181B" />
          {/* Goofy Grin */}
          <path d="M25 39.5C28.5 43 35.5 43 39 39.5" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'trophy': // Dino Champ — happy T-Rex with red sweatband
      return (
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full">
          {/* Spikes */}
          <path d="M16 19L11 16L14 24L9 25L14 31" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          {/* Dino Body & Head */}
          <path
            d="M17 62V26C17 16 24 12 35 12H45C50 12 53 16 53 21V28C53 33 49 36 44 36H37V62"
            fill="#22C55E"
            stroke="#18181B"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          {/* Red Sweatband */}
          <path d="M18 22H52.5V17H19.5" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          {/* Eye */}
          <circle cx="36" cy="26" r="3.4" fill="#FFFFFF" stroke="#18181B" strokeWidth="2" />
          <circle cx="37" cy="26" r="1.7" fill="#18181B" />
          {/* Toothy Grin */}
          <path d="M37 33H51" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M41 33L42.5 36L44 33M46 33L47.5 36L49 33" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );

    default:
      return <CharacterPortrait id="shield" />;
  }
}

export function PlayerAvatar({
  avatarId,
  size = 'md',
  className = '',
}: {
  avatarId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const key = (avatarId || 'shield').trim().toLowerCase();
  const preset = PRESET_MAP.get(key) ?? AVATAR_PRESETS[0];

  const boxSize =
    size === 'xs'
      ? 'h-7 w-7 rounded-lg'
      : size === 'sm'
        ? 'h-9 w-9 rounded-xl'
        : size === 'lg'
          ? 'h-14 w-14 rounded-2xl'
          : size === 'xl'
            ? 'h-22 w-22 rounded-2xl'
            : 'h-10 w-10 rounded-xl';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border-2 border-ink/25 shadow-[0_2px_0_0_rgba(24,24,27,0.2)] dark:border-white/20 ${boxSize} ${className}`}
      style={{ backgroundColor: preset.bg }}
      aria-label={preset.label}
      title={`${preset.label} — ${preset.tagline}`}
    >
      <CharacterPortrait id={preset.id} />
    </span>
  );
}
