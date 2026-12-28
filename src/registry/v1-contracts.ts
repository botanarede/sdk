/**
 * V1 Concrete Component Contracts — 15 SDK components.
 *
 * 12 shared blocks from botanarede-ui + 3 promoted app-local components.
 * All contracts derived from component-contracts-derived.md.
 *
 * Architecture: concrete contracts derived from current production code.
 */
import type { ComponentContract } from "./component-contract.js";
import { ContactSectionContract } from "./contracts/contact-section.js";
import { ContactTabsContract } from "./contracts/contact-tabs.js";
import { EventGridContract } from "./contracts/event-grid.js";
import { HeroCarouselContract } from "./contracts/hero-carousel.js";
import { LunchSectionContract } from "./contracts/lunch-section.js";
import { MarkdownPageContract } from "./contracts/markdown-page.js";
import { MediaGalleryContract } from "./contracts/media-gallery.js";
import { MembersGridContract } from "./contracts/members-grid.js";
import { MenuDisplayContract } from "./contracts/menu-display.js";
import { PhotoGalleryContract } from "./contracts/photo-gallery.js";
import { SiteFooterContract } from "./contracts/site-footer.js";
import { StructuredDataContract } from "./contracts/structured-data.js";
import { ContactSectionConnectedContract } from "./contracts/contact-section-connected.js";
import { ContactTabsAdvancedContract } from "./contracts/contact-tabs-advanced.js";
import { RadarSectionContract } from "./contracts/radar-section.js";
import { FaqAccordionContract } from "./contracts/faq-accordion.js";
import { AlbumGridContract } from "./contracts/album-grid.js";
import { DeclaredFormContract } from "./contracts/declared-form.js";
import { SectionDialogContract } from "./contracts/section-dialog.js";
import { TextMediaContract } from "./contracts/text-media.js";
import { MenuListContract } from "./contracts/menu-list.js";
import { CtaBannerContract } from "./contracts/cta-banner.js";
import { FloatingContactContract } from "./contracts/floating-contact.js";
import { ItemShowcaseContract } from "./contracts/item-showcase.js";

export {
  ContactSectionContract,
  ContactTabsContract,
  EventGridContract,
  HeroCarouselContract,
  LunchSectionContract,
  MarkdownPageContract,
  MediaGalleryContract,
  MembersGridContract,
  MenuDisplayContract,
  PhotoGalleryContract,
  SiteFooterContract,
  StructuredDataContract,
  ContactSectionConnectedContract,
  ContactTabsAdvancedContract,
  RadarSectionContract,
  FaqAccordionContract,
  AlbumGridContract,
  DeclaredFormContract,
  SectionDialogContract,
  TextMediaContract,
  MenuListContract,
  CtaBannerContract,
  FloatingContactContract,
  ItemShowcaseContract,
};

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
  ItemShowcase: ItemShowcaseContract,
});
