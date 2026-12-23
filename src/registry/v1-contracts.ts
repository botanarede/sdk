/**
 * V1 Concrete Component Contracts — 15 SDK components.
 *
 * 12 shared blocks from botanarede-ui + 3 promoted app-local components.
 * All contracts derived from component-contracts-derived.md.
 *
 * Architecture: concrete contracts derived from current production code.
 */
import { z } from "zod";
import type { ComponentContract } from "./component-contract.js";

// ---------------------------------------------------------------------------
// Deep-freeze helper for module-level contract declarations
// ---------------------------------------------------------------------------

/**
 * Deep-freeze a contract: freezes the object, its slots array, and
 * declaredBehaviors array. Returns the same object (frozen in place).
 */
function freeze(contract: ComponentContract): ComponentContract {
  Object.freeze(contract.slots);
  Object.freeze(contract.declaredBehaviors);
  if (contract.interactions) Object.freeze(contract.interactions);
  if (contract.motion) Object.freeze(contract.motion);
  return Object.freeze(contract);
}

// ---------------------------------------------------------------------------
// Helper schemas (reusable prop shapes)
// ---------------------------------------------------------------------------

const FormFieldSchema = z.object({
  name: z.string(),
  label: z.string(),
  type: z.enum(["text", "email", "tel", "textarea"]),
  required: z.boolean().optional(),
  placeholder: z.string().optional(),
});

const TabDefinitionSchema = z.object({
  id: z.string(),
  label: z.string(),
  content: z.any(), // ReactNode at runtime
  /** Nested section configs rendered by the host renderer. */
  sections: z
    .array(z.object({ id: z.string(), type: z.string(), props: z.record(z.string(), z.unknown()).optional() }))
    .optional(),
});

const EventItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  time: z.string().optional(),
  image: z.string().optional(),
  description: z.string().optional(),
  flyer: z.string().optional(),
  location: z.string().optional(),
  link: z.string().optional(),
});

const CarouselSlideSchema = z.object({
  desktopImage: z.string(),
  mobileImage: z.string().optional(),
  alt: z.string(),
  caption: z.string().optional(),
});

const HeroCarouselOverlaySchema = z.object({
  logo: z.string().optional(),
  logoAlt: z.string().optional(),
  title: z.string().optional(),
  tagline: z.string().optional(),
  ctaLabel: z.string().optional(),
  ctaHref: z.string().optional(),
  align: z.enum(["center", "bottom-left"]).optional(),
});

const GalleryImageSchema = z.object({
  src: z.string(),
  alt: z.string(),
});

const MediaItemSchema = z.object({
  title: z.string(),
  poster: z.string(),
  videoUrl: z.string().optional(),
});

const MemberItemSchema = z.object({
  name: z.string(),
  instrument: z.string(),
  photo: z.string(),
  instagram: z.string().optional(),
});

const MenuPageSchema = z.object({
  front: z.string(),
  back: z.string().optional(),
  label: z.string().optional(),
});

const GalleryImageItemSchema = z.object({
  src: z.string(),
  alt: z.string(),
  thumb: z.string().optional(),
});

const GallerySectionSchema = z.object({
  title: z.string().optional(),
  images: z.array(GalleryImageItemSchema),
});

/** A plain CSS value (colour): the same rule as the theme's: no quote, `;`, braces, angle brackets, backslash or `url(`. */
const PlainCssValueSchema = z
  .string()
  .regex(/^[#A-Za-z0-9(),.%\s/-]{1,64}$/, "Not a plain CSS value")
  .refine((value) => !/url\s*\(/i.test(value), "Not a plain CSS value");

const QuickLinkSchema = z.object({
  label: z.string(),
  href: z.string(),
});

const SocialLinkSchema = z.object({
  platform: z.string(),
  url: z.string(),
  icon: z.enum(["instagram", "whatsapp", "facebook", "youtube"]).optional(),
});

const OpeningHoursSchema = z.object({
  day: z.string(),
  value: z.string(),
});

const ImageWithAltSchema = z.object({
  src: z.string(),
  alt: z.string(),
});

const MenuTabSchema = z.object({
  label: z.string(),
  value: z.string(),
});

const MenuRowSchema = z
  .object({
    group: z.string(),
    name: z.string(),
    origin: z.string().optional(),
    description: z.string().optional(),
    price: z.number(),
    image: z.string().optional(),
    order: z.number().optional(),
  })
  // Rows may carry other fields: `tabField` can name any of them.
  .passthrough();

// ---------------------------------------------------------------------------
// 12 Shared Block Contracts
// ---------------------------------------------------------------------------

/**
 * ContactSection — connected component with form submission.
 * Category: connected (handles form submission through onSubmit callback).
 * Data Bindings: none (receives contact/form config through direct props).
 * Behaviors: none observed in shared block source.
 */
export const ContactSectionContract: ComponentContract = freeze({
  category: "connected",
  configSchema: z.object({
    heading: z.string().optional(),
    email: z.string().optional(),
    whatsapp: z.string().optional(),
    whatsappDisplay: z.string().optional(),
    location: z.string().optional(),
    fields: z.array(FormFieldSchema).optional(),
    submitLabel: z.string().optional(),
    submittingLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["form"],
});

/**
 * ContactTabs — section component with tab navigation.
 * Category: section.
 * Data Bindings: none (tab definitions arrive through props).
 * Behaviors: none observed (onTabChange is a callback, not a core behavior dispatch).
 */
export const ContactTabsContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    tabs: z.array(TabDefinitionSchema).optional(),
    defaultTab: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["tabs"],
});

/**
 * EventGrid — section component with collection binding support.
 * Category: section.
 * Data Bindings: collection (uses items ?? data as EventItem[]).
 * Behaviors: none observed.
 */
export const EventGridContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(EventItemSchema).optional(),
    heading: z.string().optional(),
    emptyMessage: z.string().optional(),
    columns: z.string().optional(),
    theme: z.enum(["light", "dark"]).optional(),
    ticketLabel: z.string().optional(),
    ticketEvent: z.string().optional(),
    locale: z.string().optional(),
    timeZone: z.string().optional(),
    moreLink: QuickLinkSchema.optional(),
    moreLinkPosition: z.enum(["heading", "bottom"]).optional(),
    /** The "more" link as a plain `link` (the default) or drawn as a `button`. */
    moreLinkVariant: z.enum(["link", "button"]).optional(),
    /** The section title's colour; absent keeps the text colour token. */
    titleColor: PlainCssValueSchema.optional(),
    /** The card titles' colour; absent keeps the text colour token. */
    cardTitleColor: PlainCssValueSchema.optional(),
    /** Card titles in italic; absent or `false` keeps them upright. */
    cardTitleItalic: z.boolean().optional(),
    /** The ticket button: `inline` (the default) or `block`, full width with uppercase text. */
    ticketButton: z.enum(["inline", "block"]).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
});

/**
 * HeroCarousel — section component with slides.
 * Category: section.
 * Data Bindings: none (slides and overlay are direct props).
 * Behaviors: none observed (CTA is a direct anchor).
 */
export const HeroCarouselContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    slides: z.array(CarouselSlideSchema).optional(),
    autoplay: z.boolean().optional(),
    interval: z.number().optional(),
    overlay: HeroCarouselOverlaySchema.optional(),
    height: z.string().optional(),
    arrows: z.boolean().optional(),
    /** Slide dots; shown (the default) with two or more slides, `false` hides them. */
    dots: z.boolean().optional(),
    prevLabel: z.string().optional(),
    nextLabel: z.string().optional(),
    /** How a slide change looks; absent keeps the original markup and behaviour. */
    transition: z.enum(["fade", "slide", "none"]).optional(),
    /** Accessible names of the pause and play button shown while autoplay is on. */
    pauseLabel: z.string().optional(),
    playLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["carousel"],
  motion: ["transition"],
});

/**
 * LunchSection — section component with media.
 * Category: section.
 * Data Bindings: none (media arrives through direct props).
 * Behaviors: none observed.
 */
export const LunchSectionContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    previewImage: z.string().optional(),
    videoUrl: z.string().optional(),
    galleryImages: z.array(GalleryImageSchema).optional(),
    videoKind: z.enum(["file", "embed"]).optional(),
    info: z.string().optional(),
    links: z.array(z.object({ label: z.string(), href: z.string() })).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
});

/**
 * MarkdownPage — content component with content binding.
 * Category: content.
 * Data Bindings: content (reads data?.[0] as MarkdownData).
 * Behaviors: none observed.
 */
export const MarkdownPageContract: ComponentContract = freeze({
  category: "content",
  configSchema: z.object({
    className: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "content",
  declaredBehaviors: [],
});

/**
 * MediaGallery — section component with media items.
 * Category: section.
 * Data Bindings: none (reads only direct items prop).
 * Behaviors: none observed (dialog is local state).
 */
export const MediaGalleryContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(MediaItemSchema).optional(),
    heading: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["gallery"],
});

/**
 * MembersGrid — section component with member cards.
 * Category: section.
 * Data Bindings: none (members arrive through direct prop).
 * Behaviors: none observed (Instagram is a direct anchor).
 */
export const MembersGridContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    members: z.array(MemberItemSchema).optional(),
    heading: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
});

/**
 * MenuDisplay — content component with page navigation.
 * Category: content.
 * Data Bindings: none (pages arrive through direct prop).
 * Behaviors: none observed (fullscreen callback not dispatched).
 */
export const MenuDisplayContract: ComponentContract = freeze({
  category: "content",
  configSchema: z.object({
    pages: z.array(MenuPageSchema).optional(),
    frontLabel: z.string().optional(),
    backLabel: z.string().optional(),
    fullscreenLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["gallery", "dialog"],
});

/**
 * PhotoGallery — section component with collection binding.
 * Category: section.
 * Data Bindings: collection (uses sections ?? data as GallerySection[]).
 * Behaviors: none observed.
 */
export const PhotoGalleryContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    sections: z.array(GallerySectionSchema).optional(),
    initialVisibleCount: z.number().optional(),
    columns: z.number().int().min(1).max(6).optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["gallery", "disclosure"],
});

/**
 * SiteFooter — layout component for footer slot.
 * Category: layout.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none observed (links are direct anchors).
 */
export const SiteFooterContract: ComponentContract = freeze({
  category: "layout",
  configSchema: z.object({
    brandName: z.string().optional(),
    tagline: z.string().optional(),
    quickLinks: z.array(QuickLinkSchema).optional(),
    social: z.array(SocialLinkSchema).optional(),
    copyrightYear: z.number().optional(),
    logo: z.object({ url: z.string(), alt: z.string().optional() }).optional(),
    location: z
      .object({
        heading: z.string().optional(),
        address: z.string().optional(),
        mapImage: z.string().optional(),
        mapAlt: z.string().optional(),
        mapLink: z.string().optional(),
        mapLinkLabel: z.string().optional(),
      })
      .optional(),
    restrictedLink: QuickLinkSchema.optional(),
    linksHeading: z.string().optional(),
    socialHeading: z.string().optional(),
    rightsText: z.string().optional(),
    hours: z.array(OpeningHoursSchema).optional(),
    hoursHeading: z.string().optional(),
    about: z.array(z.string()).optional(),
  }),
  slots: ["footer"],
  dataBinding: "none",
  declaredBehaviors: [],
});

/**
 * StructuredData — meta component for JSON-LD.
 * Category: meta.
 * Data Bindings: none (schemaData is direct prop).
 * Behaviors: none observed.
 */
export const StructuredDataContract: ComponentContract = freeze({
  category: "meta",
  configSchema: z.object({
    type: z.enum(["LocalBusiness", "Restaurant", "Event"]).optional(),
    schemaData: z.record(z.string(), z.unknown()).optional(),
  }),
  slots: ["header"],
  dataBinding: "none",
  declaredBehaviors: [],
});

// ---------------------------------------------------------------------------
// 3 Promoted App-Local Contracts
// ---------------------------------------------------------------------------

/**
 * ContactSectionConnected — promoted app-local connected component.
 * Derived from: component-contracts-derived.md §"Promoted App-Local Component Contracts".
 * Category: connected (multi-tenant form submission through Port).
 * Config: mirrors ContactSection (same form fields; Port-mediated submission).
 * Data Bindings: none (contact config through direct props, submission through Port).
 * Behaviors: toast — uses use-form-binding which dispatches toast for submission feedback.
 */
export const ContactSectionConnectedContract: ComponentContract = freeze({
  category: "connected",
  configSchema: z.object({
    heading: z.string().optional(),
    email: z.string().optional(),
    whatsapp: z.string().optional(),
    whatsappDisplay: z.string().optional(),
    location: z.string().optional(),
    fields: z.array(FormFieldSchema).optional(),
    submitLabel: z.string().optional(),
    submittingLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: ["toast"],
  interactions: ["form"],
});

/**
 * ContactTabsAdvanced — promoted app-local component with advanced tab interactions.
 * Derived from: component-contracts-derived.md §"Promoted App-Local Component Contracts".
 * Category: section.
 * Config: mirrors ContactTabs plus tabGroupId for cross-component synchronization.
 * Data Bindings: none (tab definitions through props).
 * Behaviors: tab-sync — PRD-declared intent; first consumer of BehaviorDispatcher tab-sync type.
 */
export const ContactTabsAdvancedContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    tabs: z.array(TabDefinitionSchema).optional(),
    defaultTab: z.string().optional(),
    tabGroupId: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: ["tab-sync"],
  interactions: ["tabs"],
});

/**
 * RadarSection — promoted app-local section component.
 * Derived from: component-contracts-derived.md §"Promoted App-Local Component Contracts".
 * Category: section.
 * Config: heading, limit, columns, emptyMessage (article listing pattern like EventGrid).
 * Data Bindings: collection (radar articles from collection port).
 * Behaviors: route-navigate — PRD-declared intent; first consumer of BehaviorDispatcher route-navigate type.
 */
export const RadarSectionContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    limit: z.number().optional(),
    columns: z.string().optional(),
    emptyMessage: z.string().optional(),
    /** Path prefix the site is served under; card links are prefixed with it exactly once. */
    basePath: z.string().optional(),
    /** Articles as a direct prop, when no collection binding feeds the section. */
    items: z
      .array(
        z.object({
          id: z.string(),
          title: z.string(),
          excerpt: z.string().optional(),
          image: z.string().optional(),
          slug: z.string().optional(),
          date: z.string().optional(),
        }),
      )
      .optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: ["route-navigate"],
});

/**
 * FaqAccordion — expandable questions plus FAQPage JSON-LD.
 * Category: section. Data Bindings: collection (items ?? data). Behaviors: none.
 */
export const FaqAccordionContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    items: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
    emptyMessage: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["disclosure"],
});

/**
 * AlbumGrid — ordered album cards with external links and a cover preview
 * Category: section. Data Bindings: collection.
 */
export const AlbumGridContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    items: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          date: z.string().optional(),
          cover: z.string().optional(),
          link: z.string().optional(),
          order: z.number().optional(),
        }),
      )
      .optional(),
    emptyMessage: z.string().optional(),
    viewLabel: z.string().optional(),
    previewLabel: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["gallery", "dialog"],
});

/**
 * DeclaredForm — a form drawn from the tenant's declaration and submitted
 * through the API. The host supplies the API client.
 * Category: section. Data Bindings: none (the form loads its definition).
 */
export const DeclaredFormContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    name: z.string().optional(),
    heading: z.string().optional(),
    submitLabel: z.string().optional(),
    successMessage: z.string().optional(),
    failureMessage: z.string().optional(),
    suggestions: z.record(z.string(), z.array(z.string())).optional(),
    fullLabel: z.string().optional(),
    locale: z.string().optional(),
    bookingWindowDays: z.number().int().positive().optional(),
    leaveMessage: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["form"],
});

// ---------------------------------------------------------------------------
// Complete V1 Contracts Map
// ---------------------------------------------------------------------------

/**
 * SectionDialog — a trigger button that opens nested sections in a modal
 * panel; the URL hash `#<hash>` opens it too.
 * Category: section. Data Bindings: none. Behaviors: none.
 */
export const SectionDialogContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    triggerLabel: z.string().optional(),
    title: z.string().optional(),
    closeLabel: z.string().optional(),
    prompt: z.string().optional(),
    hash: z.string().optional(),
    sections: z.array(z.unknown()).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
  interactions: ["dialog"],
});

/**
 * TextMedia — section component: heading, paragraphs and an optional image beside them.
 * Category: section.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none (links are direct anchors; tags are plain labels).
 */
export const TextMediaContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    heading: z.string().optional(),
    paragraphs: z.array(z.string()).optional(),
    image: ImageWithAltSchema.optional(),
    imagePosition: z.enum(["left", "right"]).optional(),
    tags: z.array(z.string()).optional(),
    links: z.array(QuickLinkSchema).optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
});

/**
 * MenuList — section component with collection binding: priced rows in tabs.
 * Category: section.
 * Data Bindings: collection (uses items ?? data as rows; the binding query chooses the menu).
 * Behaviors: none (tab state is local).
 */
export const MenuListContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    items: z.array(MenuRowSchema).optional(),
    heading: z.string().optional(),
    tabs: z.array(MenuTabSchema).optional(),
    tabField: z.string().optional(),
    locale: z.string().optional(),
    currency: z.string().optional(),
    showImages: z.boolean().optional(),
    showDescription: z.boolean().optional(),
    emptyMessage: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "collection",
  declaredBehaviors: [],
  interactions: ["tabs"],
});

/**
 * CtaBanner — section component: title, lines, an optional image and one call-to-action link.
 * Category: section.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none (the call to action is a direct anchor).
 */
export const CtaBannerContract: ComponentContract = freeze({
  category: "section",
  configSchema: z.object({
    title: z.string().optional(),
    lines: z.array(z.string()).optional(),
    image: ImageWithAltSchema.optional(),
    ctaLabel: z.string().optional(),
    ctaHref: z.string().optional(),
  }),
  slots: ["main"],
  dataBinding: "none",
  declaredBehaviors: [],
});

/**
 * FloatingContact — layout component for the footer slot: one fixed bottom-right contact link.
 * Category: layout.
 * Data Bindings: none (all content through direct props).
 * Behaviors: none (a direct anchor, like the SiteFooter social links).
 */
export const FloatingContactContract: ComponentContract = freeze({
  category: "layout",
  configSchema: z.object({
    href: z.string().optional(),
    label: z.string().optional(),
    icon: z.enum(["whatsapp", "phone", "mail"]).optional(),
  }),
  slots: ["footer"],
  dataBinding: "none",
  declaredBehaviors: [],
});

/**
 * All 23 v1 SDK component contracts as a frozen record.
 * Can be passed directly to createRegistry() for the default v1 registry.
 * The map and its individual contracts are frozen to prevent external mutation.
 */
export const V1_COMPONENT_CONTRACTS: Readonly<Record<string, ComponentContract>> = Object.freeze({
  // 12 shared blocks
  ContactSection: ContactSectionContract,
  ContactTabs: ContactTabsContract,
  EventGrid: EventGridContract,
  HeroCarousel: HeroCarouselContract,
  LunchSection: LunchSectionContract,
  MarkdownPage: MarkdownPageContract,
  MediaGallery: MediaGalleryContract,
  MembersGrid: MembersGridContract,
  MenuDisplay: MenuDisplayContract,
  PhotoGallery: PhotoGalleryContract,
  SiteFooter: SiteFooterContract,
  StructuredData: StructuredDataContract,
  // 3 promoted app-local
  ContactSectionConnected: ContactSectionConnectedContract,
  ContactTabsAdvanced: ContactTabsAdvancedContract,
  RadarSection: RadarSectionContract,
  // 3 added for the pilot-tenant pages
  FaqAccordion: FaqAccordionContract,
  AlbumGrid: AlbumGridContract,
  DeclaredForm: DeclaredFormContract,
  // added for the pilot-tenant parity run
  SectionDialog: SectionDialogContract,
  // home-page primitives
  TextMedia: TextMediaContract,
  MenuList: MenuListContract,
  CtaBanner: CtaBannerContract,
  FloatingContact: FloatingContactContract,
});
