/**
 * Components entry point — @botanarede/sdk/react/components
 *
 * Default React implementations for all 15 v1 component contracts.
 * Each component accepts CmsComponentProps (from root) and uses React as peer.
 *
 * Architecture: components import from root only, not /react or /theme. Styling uses theme token CSS custom properties directly.
 */

// Re-export CmsComponentProps for convenience
export type { CmsComponentProps } from "../../core/component-props.js";
export type { ImageLoader } from "../../core/image.js";

// 12 shared block components
export { ContactSection } from "./contact-section.js";
export type { ContactFormRenderer, ContactFormRequest } from "./helpers.js";
export { ContactTabs } from "./contact-tabs.js";
export { EventGrid } from "./event-grid.js";
export { HeroCarousel } from "./hero-carousel.js";
export { LunchSection } from "./lunch-section.js";
export { MarkdownPage } from "./markdown-page.js";
export { MediaGallery } from "./media-gallery.js";
export { MembersGrid } from "./members-grid.js";
export { MenuDisplay } from "./menu-display.js";
export { PhotoGallery } from "./photo-gallery.js";
export { SiteFooter } from "./site-footer.js";
export { StructuredData } from "./structured-data.js";

// 3 promoted app-local components
export { ContactSectionConnected } from "./contact-section-connected.js";
export { ContactTabsAdvanced } from "./contact-tabs-advanced.js";
export { RadarSection } from "./radar-section.js";

// Added for the pilot-tenant pages
export { FaqAccordion, faqJsonLd } from "./faq-accordion.js";
export { AlbumGrid, sortAlbums } from "./album-grid.js";
export { formatEventDate } from "./event-grid.js";

// Added for the pilot-tenant parity run
export { SectionDialog } from "./section-dialog.js";

// Home-page primitives
export { TextMedia } from "./text-media.js";
export { MenuList } from "./menu-list.js";
export { CtaBanner } from "./cta-banner.js";
export { FloatingContact } from "./floating-contact.js";
export { ItemShowcase } from "./item-showcase.js";
