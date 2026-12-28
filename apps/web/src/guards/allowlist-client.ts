/**
 * Every file that starts with a `"use client"` directive, and why. A new client file has to be added
 * here with a one-line reason; `SERVER CANDIDATE` marks the ones that could shrink or go server-side
 * (`docs/ui/inventory-2026-10.md`, section 4). Remove an entry when the directive goes.
 */
export const CLIENT_FILES: Readonly<Record<string, string>> = {
  "app/dev/ui/Demos.tsx": "showcase state for Modal, Popover and the toggle chip (dev only)",
  "app/dev/ui/SegmentedDemo.tsx": "showcase state for SegmentedControl (dev only)",
  "ui/dialog-core.ts": "hook: showModal, scroll lock, backdrop click on the native dialog",
  "ui/PhotoSlider.tsx": "scroll position state and ResizeObserver for the prev/next buttons",
  "photo-picture.tsx":
    "next/image's getImageProps with the client-only loader; keeps the srcsets out of the RSC payload",
  "ui/Tabs.tsx": "selected-tab state and roving focus",
  "ui/Toast.tsx": "toast queue state, timers and context",
  "ui/FilterTabs.tsx": "roving focus and arrow-key handling of the tab row",
  "features/kabinet/shared/page-save.tsx":
    "registry of dirty sections and the save-all state of the page bar",
  "features/kabinet/shared/save-pill.tsx":
    "the 4 s confirmation timer with hover/focus pause, and the phone/desktop media query",
  "ui/PerchedWords.tsx":
    "measures which word ends the first line (layout and font decide) to seat the mascot",
  "ui/Menu.tsx": "controlled open state, outside-press and Esc listeners",
  "ui/Modal.tsx": "controlled dialog; refs and the dialog core",
  "ui/PasswordField.tsx": "show/hide toggle state",
  "ui/ErrorSummary.tsx":
    "item buttons focus their field (click handler); ref is the form's focus target",
  "ui/Combobox.tsx": "query state, debounce, abort, active option, dialog below tablet",
  "ui/ComboboxMulti.tsx":
    "open state, query, active row, top-layer popover positioning, key handling",
  "ui/Popover.tsx": "open state, outside-press and Esc listeners",
  "ui/Tooltip.tsx": "hover and focus state, Esc listener, top-layer positioning",
  "ui/InfoTip.tsx": "open state, outside-press, Esc and focus listeners, top-layer positioning",
  "ui/StickyActionBar.tsx":
    "VisualViewport listeners (keyboard lift), ResizeObserver and a focus listener for scroll padding",
  "ui/Sheet.tsx": "open state and hash-link upgrade to showModal; no-JS :target path stays",
  "app/global-error.tsx":
    "Next error boundary for a throwing root layout (must be client); reports the error, retry button",
  "app/tvaryny/error.tsx": "Next error boundary (must be client); retry button, focus on mount",
  "features/animal-detail/RevealFlow.tsx":
    "contact-reveal button + dialog open state, calls reveal",
  "features/animal-detail/ShareButton.tsx": "navigator.share / clipboard on click",
  "features/animal-detail/SameShelterNav.tsx":
    "same-shelter card clicks: a full page from the page, a replace inside the overlay",
  "features/animal-overlay/AnimalOverlay.tsx":
    "intercepted-route modal: router.back, Esc, focus trap, scroll lock, entrance animation",
  "features/chrome/SiteAnalytics.tsx": "Vercel Analytics component",
  "features/controls/useModalFocus.ts": "hook: focus trap and restore",
  "features/controls/useScrollingClass.ts": "hook: scroll listener toggling a class",
  "features/filters/use-feed-filters.ts": "hook: filter state persisted via window",
  "features/gallery/CityFacetChoices.tsx":
    "expanded and query state for the long city list (show all, local filter)",
  "features/gallery/ArrowKeyGrid.tsx": "2D arrow-key navigation over the card grid",
  "features/gallery/FilterSheetLazy.tsx": "next/dynamic must be called from a client module",
  "features/gallery/FilterSheet.tsx":
    "draft state, drill-down views, form submit and close through the router",
  "features/gallery/GalleryFilterDropdowns.tsx":
    "selector pills: router.replace in a transition, useOptimistic pressed state",
  "features/gallery/ReplaceNav.tsx": "router.replace on filter link click (no history entry)",
  "features/kabinet/SignInCard.tsx": "sign-in form, fetch, resend timer",
  "features/kabinet/AccountMenu.tsx":
    "header menus: the kit Popover (tablet+) and Sheet (phone) need client parents",
  "features/kabinet/SignOutButton.tsx": "POST sign-out then navigate",
  "features/kabinet/SupportBanner.tsx": "exit-support POST button",
  "features/kabinet/animal-form/AnimalForm.tsx":
    "large form: state, submit, browser client, unsaved-changes guard",
  "features/kabinet/animal-form/FormSections.tsx":
    "Low value to change (only used inside client AnimalForm): controlled inputs (onChange props)",
  "features/kabinet/animal-form/PhotoSection.tsx":
    "photo upload with pointer drag-reorder, browser client",
  "features/kabinet/photos/CropDialog.tsx":
    "crop frame: react-easy-crop's drag, pinch and zoom state inside the kit Modal (lazy chunk)",
  "features/kabinet/animal-list/AnimalList.tsx":
    "card menus, dialogs, toasts, browser-client mutations",
  "features/kabinet/animal-list/AnimalManageCard.tsx":
    "the card's status and ⋯ menus (kit Menu, controlled)",
  "features/kabinet/install/InstallRow.tsx":
    "browser-only install state (prompt event, display mode, localStorage) and the steps dialog",
  "features/kabinet/install/InstallListener.tsx": "appinstalled listener and its analytics event",
  "features/kabinet/animal-list/ListDialogs.tsx": "three confirm dialogs with local state",
  "features/kabinet/operator/HistoryList.tsx":
    'SERVER CANDIDATE (server list + small load-more island): "load more" through the browser client',
  "features/kabinet/operator/ShelterRows.tsx":
    "SERVER CANDIDATE (server rows + island for the filter): row list with status filter and browser-client paging",
  "features/kabinet/operator/applications/QueueDecisions.tsx":
    "the «Заявки» block's accept/reject and donation buttons, reason dialog, request state",
  "features/kabinet/operator/actions/AdminsManager.tsx": "invite/remove admins form + dialog",
  "features/kabinet/operator/actions/DecisionPanel.tsx": "verification decision controls + dialogs",
  "features/kabinet/operator/actions/DonationDecision.tsx":
    "approve/reject/remove donation link buttons",
  "features/kabinet/operator/actions/DeleteShelter.tsx":
    "delete-shelter button and dialog: live counts, typed-name confirm, request state",
  "features/kabinet/operator/DeletedNotice.tsx":
    "reads the one-time deleted-shelter line from session storage",
  "features/kabinet/operator/actions/DonationRemoveDialog.tsx":
    "reason textarea inside the kit Modal",
  "features/kabinet/operator/actions/OperatorActionsRoot.tsx":
    "router.refresh wrapper around the provider",
  "features/kabinet/operator/actions/ReasonDialog.tsx": "reason textarea inside the kit Modal",
  "features/kabinet/operator/actions/AboutForm.tsx":
    "inline edit form for the shelter's text, focus management",
  "features/kabinet/operator/actions/RenameForm.tsx": "inline rename form, focus management",
  "features/kabinet/operator/actions/AddEvidencePanel.tsx": "add-evidence panel with state",
  "features/kabinet/operator/actions/EarlyListingPanel.tsx":
    "allow/withdraw early listing: confirm dialog and request state",
  "features/kabinet/operator/actions/ReminderPanel.tsx":
    "operator switch for the weekly reminder email: request state and notices",
  "features/kabinet/operator/actions/ResubmitPanel.tsx": "resubmit evidence panel with state",
  "features/kabinet/operator/actions/SupportEntry.tsx": "start-support-view button",
  "features/kabinet/operator/actions/VerifiedDataEditor.tsx":
    "legal-data and address edit forms with state",
  "features/kabinet/operator/actions/operator-actions.tsx":
    "React context + pending/outcome state for operator actions",
  "features/kabinet/operator/actions/use-router-reread.ts":
    "hook: router.refresh after a mutation, transition",
  "features/kabinet/operator/create/CreateShelterForm.tsx": "create-shelter form",
  "features/kabinet/operator/create/CreatedShelter.tsx": "copy-to-clipboard success state",
  "features/kabinet/operator/evidence-editor/EvidenceEditor.tsx": "dynamic evidence rows",
  "features/kabinet/password/ChangePasswordSection.tsx": "password-change form",
  "features/kabinet/password/ForgotPasswordCard.tsx": "forgot-password form",
  "features/kabinet/password/InviteUnusableCard.tsx":
    "uses useTokenOutOfAddressBar (strips token from URL)",
  "features/kabinet/password/NewPasswordFields.tsx": "two controlled password inputs",
  "features/kabinet/registration/ResendConfirmationButton.tsx":
    "resend press: pending state and the answer beside the button",
  "features/kabinet/registration/ConfirmEmailActions.tsx":
    "«Змінити пошту»: the form's open state, its fields and each answer",
  "features/kabinet/registration/EmailLinkCard.tsx":
    "email-link pages: useActionState for the button's answer, token strip",
  "features/kabinet/password/ResetPasswordCard.tsx": "reset form, token strip",
  "features/kabinet/password/SetPasswordCard.tsx": "set-password form, token strip",
  "features/kabinet/password/use-token-out-of-address-bar.ts":
    "hook: history.replaceState to drop the token",
  "features/kabinet/profile-edit/AboutSection.tsx":
    "text form with the live counter and save state",
  "features/kabinet/profile-edit/ContactFields.tsx": "controlled contact inputs",
  "features/kabinet/profile-edit/ContactsSection.tsx": "section form with save state",
  "features/kabinet/profile-edit/DonationSection.tsx": "donation link form",
  "features/kabinet/profile-edit/LiveVerificationStatus.tsx":
    "context so the header chip follows a pause or resume",
  "features/kabinet/profile-edit/LogoSection.tsx": "logo upload via browser client",
  "features/kabinet/profile-edit/NameSection.tsx":
    "section form with save state (the shelter's name)",
  "features/kabinet/profile-edit/OrganisationKindSection.tsx":
    "the «Хто ви» select's value and its page-bar save",
  "features/kabinet/profile-edit/PauseControl.tsx": "pause/unpause dialog",
  "features/kabinet/profile-edit/ProfileEditor.tsx": "editor shell: section states, browser client",
  "features/registration/RegistrationForm.tsx":
    "registration form: two steps, useActionState, kept values, blur checks, city picker, full-load exit",
  "features/registration/RegistrationSignOut.tsx":
    "«Вийти» on /prytulkam: the sign-out call, busy and failed state, then a reload",
  "features/registration/OpenAnchoredDetails.tsx":
    "opens the /prytulkam question an anchor names (load, hashchange, same-page link click)",
  "features/likes/SaveButton.tsx": "toggles saved state in localStorage",
  "features/likes/SavedButton.tsx": "reads saved count from localStorage after hydration",
  "features/likes/SavedCards.tsx":
    "the saved list: reads localStorage after hydration, remove buttons",
  "features/reveal/ContactRevealDialog.tsx": "own modal: focus, Esc, scroll lock, reveal call",
  "features/reveal/useReveal.ts": "hook: reveal call via the browser client",
  "image-loader.ts":
    "next/image custom loader; directive is deliberate (next.config.ts comment: a function prop from a Server Component into next/image fails at request time)",
};
