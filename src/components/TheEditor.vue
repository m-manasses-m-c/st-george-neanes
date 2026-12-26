<script setup lang="ts">
import 'vue3-tabs-chrome/dist/vue3-tabs-chrome.css';

import {
  PhArrowLineLeft,
  PhArrowLineRight,
  PhArrowsIn,
  PhFilePdf,
  PhMagnifyingGlass,
  PhPause,
  PhPlay,
  PhTextT,
  PhTrash,
  PhX,
  PhXCircle,
} from '@phosphor-icons/vue';
import {
  createReusableTemplate,
  useEventListener,
  useLocalStorage,
} from '@vueuse/core';
import { getFontEmbedCSS, toPng } from 'html-to-image';
import i18next from 'i18next';
import { useTranslation } from 'i18next-vue';
import { debounce, throttle } from 'throttle-debounce';
import {
  computed,
  type CSSProperties,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  shallowRef,
  type StyleValue,
  toRaw,
  useTemplateRef,
  watch,
} from 'vue';
import { toast } from 'vue-sonner';
import type { Tab } from 'vue3-tabs-chrome';
import Vue3TabsChrome from 'vue3-tabs-chrome';

import WorkspacePageMeasurement from '@/automation/components/WorkspacePageMeasurement.vue';
import WorkspaceTextBoxMeasurement from '@/automation/components/WorkspaceTextBoxMeasurement.vue';
import { useEditorDocumentAutomation } from '@/automation/renderer/useEditorDocumentAutomation';
import { useWorkspaceMeasurements } from '@/automation/renderer/useWorkspaceMeasurements';
import AboutDialog from '@/components/AboutDialog.vue';
import DeveloperPane from '@/components/DeveloperPane.vue';
import DocumentPropertiesDialog from '@/components/DocumentPropertiesDialog.vue';
import type DropCap from '@/components/DropCap.vue';
import EditorPreferencesDialog from '@/components/EditorPreferencesDialog.vue';
import type {
  ExportAsLatexSettings,
  ExportAsMusicXmlSettings,
  ExportAsPngSettings,
} from '@/components/ExportDialog.types';
import { ExportFormat } from '@/components/ExportDialog.types';
import ExportDialog from '@/components/ExportDialog.vue';
import FileMenuBar from '@/components/FileMenuBar.vue';
import FootnoteContextMenu from '@/components/FootnoteContextMenu.vue';
import FootnotePropertiesDialog from '@/components/FootnotePropertiesDialog.vue';
import InterpretationPane from '@/components/InterpretationPane.vue';
import LyricsPane from '@/components/LyricsPane.vue';
import McpSetupDialog from '@/components/McpSetupDialog.vue';
import ModeKeyDialog from '@/components/ModeKeyDialog.vue';
import NeumeComboSelector from '@/components/NeumeComboSelector.vue';
import NeumeSelector from '@/components/NeumeSelector.vue';
import PageSetupDialog from '@/components/PageSetupDialog.vue';
import ParagraphStylesDialog from '@/components/ParagraphStylesDialog.vue';
import PhoneBottomNav from '@/components/phone/PhoneBottomNav.vue';
import PhoneEditBar from '@/components/phone/PhoneEditBar.vue';
import PhoneHoldName from '@/components/phone/PhoneHoldName.vue';
import PhoneInsertGrid from '@/components/phone/PhoneInsertGrid.vue';
import PhoneMenu from '@/components/phone/PhoneMenu.vue';
import PhonePlaybackBar from '@/components/phone/PhonePlaybackBar.vue';
import PhoneSelectionBar from '@/components/phone/PhoneSelectionBar.vue';
import PhoneShareSheet from '@/components/phone/PhoneShareSheet.vue';
import PhoneSignPalette from '@/components/phone/PhoneSignPalette.vue';
import type {
  PhoneMarkGroup,
  PhoneMenuAction,
  PhoneMode,
  PhoneSignGroup,
  PhoneTab,
} from '@/components/phone/phoneTab';
import PhoneTopBar from '@/components/phone/PhoneTopBar.vue';
import PlaybackSettingsDialog from '@/components/PlaybackSettingsDialog.vue';
import type { InspectorContext } from '@/components/properties/InspectorContext';
import PropertiesPane from '@/components/properties/PropertiesPane.vue';
import RecoveryDialog from '@/components/RecoveryDialog.vue';
import RichTextToolbar from '@/components/RichTextToolbar.vue';
import RulesetPane from '@/components/RulesetPane.vue';
import type { ScorePageHandlers } from '@/components/ScorePageContent.types';
import ScorePageContent from '@/components/ScorePageContent.vue';
import SearchText from '@/components/SearchText.vue';
import SyllablePositioningDialog from '@/components/SyllablePositioningDialog.vue';
import TextBox from '@/components/TextBox.vue';
import TextBoxRich from '@/components/TextBoxRich.vue';
import ToolbarDropCap from '@/components/ToolbarDropCap.vue';
import ToolbarLyrics from '@/components/ToolbarLyrics.vue';
import ToolbarMain from '@/components/ToolbarMain.vue';
import ToolbarMartyria from '@/components/ToolbarMartyria.vue';
import ToolbarModeKey from '@/components/ToolbarModeKey.vue';
import ToolbarNeume from '@/components/ToolbarNeume.vue';
import ToolbarTextBox from '@/components/ToolbarTextBox.vue';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonGroup, ButtonGroupText } from '@/components/ui/button-group';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { Spinner } from '@/components/ui/spinner';
import WorkspaceDockLayout from '@/components/WorkspaceDockLayout.vue';
import { useEditorServices } from '@/composables/useEditorServices';
import { useFootnoteProperties } from '@/composables/useFootnoteProperties';
import { useKeepAwake } from '@/composables/useKeepAwake';
import type {
  LibraryNewArgs,
  LibraryOpenArgs,
} from '@/composables/useLibraryHome';
import { LibraryEvents, useLibraryHome } from '@/composables/useLibraryHome';
import {
  type LiveLayoutTrial,
  useLiveWorkspaceLayout,
} from '@/composables/useLiveWorkspaceLayout';
import { useNeumeCombinations } from '@/composables/useNeumeCombinations';
import { usePhoneLayout } from '@/composables/usePhoneLayout';
import { useResizeObserver } from '@/composables/useResizeObserver';
import {
  clearActiveEditor,
  focusLastActiveEditorForOwner,
  isActiveEditorForOwner,
  useActiveEditorForOwner,
} from '@/composables/useRichTextEditorRegistry';
import { useRichTextFootnotes } from '@/composables/useRichTextFootnotes';
import { useRuleset } from '@/composables/useRuleset';
import {
  canPasteIntoScoreSelection,
  planRangePasteOperation,
  useScoreDragSelection,
} from '@/composables/useScoreDragSelection';
import { useScoreRendering } from '@/composables/useScoreRendering';
import { useStaffEditingContext } from '@/composables/useStaffEditingContext';
import { useStaffLyrics } from '@/composables/useStaffLyrics';
import { EventBus } from '@/eventBus';
import { resolveLanguagePreference } from '@/i18n';
import { editorPreferencesKey } from '@/injectionKeys';
import type {
  CloseWorkspacesArgs,
  ExportWorkspaceAsImageReplyArgs,
  ExportWorkspaceReplyArgs,
  FileMenuImportOcrArgs,
  FileMenuImportPdfArgs,
  FileMenuInsertTextboxArgs,
  FileMenuOpenImageArgs,
  FileMenuOpenScoreArgs,
  FileMenuViewPaneVisibilityArgs,
  FileMenuViewStatusBarVisibilityArgs,
  FileMenuViewZoomArgs,
  RecoveryCandidateArgs,
  RecoverySnapshotArgs,
  ShowMessageBoxReplyArgs,
  WorkspaceZoomState,
} from '@/ipc/ipcChannels';
import {
  CloseWorkspacesDisposition,
  IpcMainChannels,
  IpcRendererChannels,
} from '@/ipc/ipcChannels';
import type { EditorPaneLayout } from '@/models/EditorEnvironment';
import {
  DEFAULT_PANE_ACCORDION_STATE,
  EditorEnvironment,
} from '@/models/EditorEnvironment';
import {
  EditorPreferences,
  type ScoreOverlaySettings,
} from '@/models/EditorPreferences';
import type { LineBreakType, ScoreElement } from '@/models/Element';
import {
  AlternateLineElement,
  AnnotationElement,
  canKeepWithNext,
  DropCapElement,
  ElementType,
  FootnoteAnchorElement,
  ImageBoxElement,
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  RICH_TEXT_BOX_CONTENT_KEYS,
  RichTextBoxElement,
  TempoElement,
  TextBoxElement,
} from '@/models/Element';
import { EntryMode } from '@/models/EntryMode';
import type { Footnote } from '@/models/Footnote';
import type {
  ElementOverlayBox,
  ElementOverlayDiagnostics,
} from '@/models/LayoutDiagnostics';
import { modeKeyTemplates } from '@/models/ModeKeys';
import type { NeumeCombination } from '@/models/NeumeCommonCombinations';
import { getNoteLabelSelector } from '@/models/NeumeI18nMappings';
import {
  areVocalExpressionsEquivalent,
  getSecondaryGorgonNeume,
  getSecondaryNeume,
  measureBarAboveToLeft,
  onlyTakesBottomKlasma,
  onlyTakesTopGorgon,
  onlyTakesTopKlasma,
} from '@/models/NeumeReplacements';
import type {
  Fthora,
  Ison,
  MeasureBar,
  MeasureNumber,
  Note,
  TempoSign,
  Tie,
} from '@/models/Neumes';
import {
  type Accidental,
  GorgonNeume,
  NeumeSelection,
  QuantitativeNeume,
  TimeNeume,
  VocalExpressionNeume,
} from '@/models/Neumes';
import type { Page } from '@/models/Page';
import { PageSetup } from '@/models/PageSetup';
import type {
  ParagraphStyle,
  ResolvedParagraphStyle,
} from '@/models/ParagraphStyle';
import {
  BUILT_IN_PARAGRAPH_STYLE_IDS,
  createDefaultParagraphStyles,
  getTextBoxParagraphStyleFallbackId,
  resolveParagraphStyle,
} from '@/models/ParagraphStyle';
import type { DocumentProperties } from '@/models/Score';
import { Score } from '@/models/Score';
import type { ScoreElementSelectionRange } from '@/models/ScoreElementSelectionRange';
import type { WorkspaceLocalStorage, ZoomFitMode } from '@/models/Workspace';
import {
  formatZoomPercent,
  MAX_ZOOM,
  MIN_ZOOM,
  Workspace,
  ZOOM_LEVELS,
} from '@/models/Workspace';
import {
  createDefaultPaneVisibility,
  type WorkspacePaneId,
  type WorkspacePaneVisibility,
} from '@/models/WorkspacePane';
import {
  AudioServiceEventNames,
  AudioState,
} from '@/services/audio/AudioService';
import {
  BASE_RULESET_ID,
  createNewLibraryScore,
  loadBaseRuleset,
} from '@/services/audio/BaseRuleset';
import type { PlaybackInstrument } from '@/services/audio/Instruments';
import {
  type InterpretationRule,
  toInterpretationSign,
} from '@/services/audio/Interpretation';
import type {
  PlaybackOptions,
  PlaybackSequenceEvent,
} from '@/services/audio/PlaybackService';
import { createPlaybackOptions } from '@/services/audio/PlaybackService';
import { getPracticeUnits, type PracticeUnit } from '@/services/audio/Practice';
import {
  activeRuleElements,
  ruleActionAt,
  ruleSeparator,
} from '@/services/audio/Ruleset';
import { loadSamples } from '@/services/audio/Samples';
import type { Tuning } from '@/services/audio/tuning';
import {
  type DocumentSaveResult,
  saveDocument,
} from '@/services/documentPersistence';
import {
  createMartyriaUpdateCommand,
  createNoteUpdateCommand,
  getFthoraChange,
  getMartyriaAlignmentChange,
  hasPrecedingPitchContext,
} from '@/services/elementEditing';
import { fontCatalog } from '@/services/FontCatalog';
import {
  captureFootnotes,
  elementFootnoteIds,
  footnoteRemovalCommands,
  orderedFootnotes,
  planFootnoteInsertion,
  planFootnoteRemoval,
  prepareFootnotePaste,
  transferFootnoteReference,
} from '@/services/FootnoteService';
import type { Command, HistoryState } from '@/services/history/CommandService';
import { CommandFactory } from '@/services/history/CommandService';
import { ByzHtmlExporter } from '@/services/integration/ByzHtmlExporter';
import {
  LatexExporterOptions,
  LatexFontFaceResolutionError,
} from '@/services/integration/LatexExporter';
import { canShareFile } from '@/services/ipc/shareFile';
import {
  LayoutService,
  type OverlayDiagnosticsContext,
} from '@/services/LayoutService';
import {
  createDocument as createLibraryDocument,
  getDocument as getLibraryDocument,
  readDocument as readLibraryDocument,
  writeDocument as writeLibraryDocument,
} from '@/services/library/LibraryStore';
import { createScoreFile } from '@/services/library/scoreFile';
import { createParagraphStyleUpdateCommands } from '@/services/paragraphStyles';
import {
  PlaybackScrollTracker,
  scrollPlayingElementIntoView,
} from '@/services/playbackScroll';
import {
  classifyRecoveryCandidates,
  getRecoveryCandidateGroupRecoveryIds,
  getRecoveryCandidateSiblingRecoveryIds,
} from '@/services/recovery/recoveryCandidates';
import { getBundledFontLoadDescriptors } from '@/services/rendering/fontReadiness';
import {
  createReflowPageSetup,
  getContentBottom,
  ReflowHeights,
  withPageSetup,
} from '@/services/rendering/phoneReflow';
import type { ScoreRenderSnapshot } from '@/services/rendering/scoreRenderSnapshot';
import type { LiveLayoutOutcome } from '@/services/rendering/settleWorkspace';
import type { MeasuredTextBox } from '@/services/rendering/textBoxMeasurement';
import { assertVisualExportFits } from '@/services/rendering/visualExportValidation';
import { needsFootnoteSettlement } from '@/services/rendering/workspaceLayoutSettlement';
import { SaveService } from '@/services/SaveService';
import { inlineText, sheetKeyAction } from '@/services/SheetKeyboard';
import { TextMeasurementService } from '@/services/TextMeasurementService';
import {
  collectClipboardParagraphStyleIdsFromElements,
  collectClipboardParagraphStylesForPassageAndFootnotes,
  collectClipboardParagraphStylesFromElements,
  collectClipboardParagraphStylesFromStyleIds,
  resolveClipboardParagraphStyles,
  rewriteClipboardElementParagraphStyleIds,
  rewriteClipboardNoteFormatParagraphStyleId,
  rewriteClipboardTextBoxFormatParagraphStyleId,
} from '@/utils/clipboardParagraphStyles';
import { GORTHMIKON, PELASTIKON, TATWEEL } from '@/utils/constants';
import { downloadFile } from '@/utils/downloadFile';
import {
  isDropCapElement,
  isImageBoxElement,
  isMartyriaElement,
  isModeKeyElement,
  isRichTextBoxElement,
  isSyllableElement,
  isTempoElement,
  isTextBoxElement,
} from '@/utils/elementTypeGuards';
import { resolveFontCss } from '@/utils/fontStyle';
import { getCursorPosition } from '@/utils/getCursorPosition';
import { getFileNameFromPath } from '@/utils/getFileNameFromPath';
import { isElectron } from '@/utils/isElectron';
import { isTouchDevice } from '@/utils/isTouchDevice';
import { resolvePageMargins } from '@/utils/PageMargins';
import {
  getDisplayedPageNumber,
  isDisplayedPageNumberOdd,
  isRightHandPage,
} from '@/utils/PageNumbering';
import type { TokenMetadata } from '@/utils/replaceTokens';
import {
  hasMeaningfulRichTextHtmlContent,
  setRichTextLanguage,
} from '@/utils/richTextLanguage';
import { richTextParagraphStyleClassName } from '@/utils/richTextParagraphStyleClasses';
import { buildRichTextParagraphStyleCss } from '@/utils/richTextParagraphStyleCss';
import {
  isSectionMarker,
  resolveRunningMarkerPageMetadata,
} from '@/utils/runningMarkers';
import { shallowEquals } from '@/utils/shallowEquals';
import { TestFileGenerator } from '@/utils/TestFileGenerator';
import { TestFileType } from '@/utils/TestFileType';
import { withZoom } from '@/utils/withZoom';

interface Vue3TabsChromeComponent {
  addTab: (...newTabs: Array<Tab>) => void;
  doLayout: () => void;
  removeTab: (tabKey: string | number) => void;
}

const noteElementCommandFactory: CommandFactory<NoteElement> =
  new CommandFactory<NoteElement>(createNoteUpdateCommand);

const martyriaCommandFactory: CommandFactory<MartyriaElement> =
  new CommandFactory<MartyriaElement>(createMartyriaUpdateCommand);

const tempoCommandFactory: CommandFactory<TempoElement> =
  new CommandFactory<TempoElement>();

const annotationCommandFactory: CommandFactory<AnnotationElement> =
  new CommandFactory<AnnotationElement>();

const alternateLineCommandFactory: CommandFactory<AlternateLineElement> =
  new CommandFactory<AlternateLineElement>();

const textBoxCommandFactory: CommandFactory<TextBoxElement> =
  new CommandFactory<TextBoxElement>();

const imageBoxCommandFactory: CommandFactory<ImageBoxElement> =
  new CommandFactory<ImageBoxElement>();

const modeKeyCommandFactory: CommandFactory<ModeKeyElement> =
  new CommandFactory<ModeKeyElement>();

const dropCapCommandFactory: CommandFactory<DropCapElement> =
  new CommandFactory<DropCapElement>();

const scoreCommandFactory: CommandFactory<Score> = new CommandFactory<Score>();

const scoreElementCommandFactory: CommandFactory<ScoreElement> =
  new CommandFactory<ScoreElement>();

const pageSetupCommandFactory: CommandFactory<PageSetup> =
  new CommandFactory<PageSetup>();

const documentPropertiesCommandFactory: CommandFactory<DocumentProperties> =
  new CommandFactory<DocumentProperties>();

let untitledIndex = 1;

const navigableElements = [
  ElementType.Note,
  ElementType.Martyria,
  ElementType.Tempo,
  ElementType.Empty,
  ElementType.DropCap,
  ElementType.TextBox,
  ElementType.ImageBox,
  ElementType.ModeKey,
];

const keydownThrottleIntervalMs = 100;
const tabsRef = useTemplateRef<Vue3TabsChromeComponent>('tabsRef');
const workspaceTabStripRef = useTemplateRef<HTMLElement>(
  'workspaceTabStripRef',
);
const searchTextRef =
  useTemplateRef<InstanceType<typeof SearchText>>('searchTextRef');
const pageBackgroundRef = useTemplateRef<HTMLElement>('pageBackgroundRef');
const pagesRef = useTemplateRef<HTMLElement[]>('pagesRef');
const {
  audioService,
  ipcService,
  latexExporter,
  lyricService,
  musicXmlExporter,
  neumeKeyboard,
  ocrImporter,
  pdfImporter,
  platformService,
  playbackService,
  textSearchService,
} = useEditorServices();
const { addUserNeumeCombination } = useNeumeCombinations();
const { t } = useTranslation();
const { observe: observePageBackgroundResize } = useResizeObserver();
const { observe: observeWorkspaceTabStripResize } = useResizeObserver();

let workspaceTabLayoutFrameId: number | null = null;
let workspaceTabLayoutPending = false;

function scheduleWorkspaceTabLayout() {
  // Dockview can change the center width without a window resize, so defer the
  // tab relayout until the pane geometry has settled.
  if (workspaceTabLayoutPending) {
    return;
  }

  workspaceTabLayoutPending = true;
  void nextTick(() => {
    if (!workspaceTabLayoutPending) {
      return;
    }

    workspaceTabLayoutFrameId = window.requestAnimationFrame(() => {
      workspaceTabLayoutFrameId = null;
      workspaceTabLayoutPending = false;
      tabsRef.value?.doLayout();
    });
  });
}

const scorePageContents =
  useTemplateRef<InstanceType<typeof ScorePageContent>[]>('scorePageContents');

function getPageContent(pageIndex: number) {
  return scorePageContents.value?.find(
    (page) => page.getPageIndex() === pageIndex,
  );
}

function getElementComponent<T>(index: number): T | undefined {
  return getElementComponentForElement<T>(activeElements.value[index]);
}

function getElementComponentForElement<T>(
  element: ScoreElement | undefined,
): T | undefined {
  if (element === undefined) {
    return;
  }
  for (const page of scorePageContents.value ?? []) {
    const component = page.getElementRef<T>(element);
    if (component != null) {
      return component;
    }
  }
}

function getLyricsComponent(index: number) {
  return getLyricsComponentForElement(activeElements.value[index]);
}

function getLyricsComponentForElement(element: ScoreElement | undefined) {
  if (element === undefined) {
    return;
  }
  for (const page of scorePageContents.value ?? []) {
    const component = page.getLyricsRef(element);
    if (component != null) {
      return component;
    }
  }
}

type RichTextBoxComponent = {
  focus: () => void;
  getPendingUpdates: () => Partial<RichTextBoxElement> | null;
};

const preferredRichTextBoxFocusTarget = ref<{
  element: RichTextBoxElement;
  pageIndex: number;
  region: 'header' | 'footer';
} | null>(null);

const searchTextQuery = ref('');
const searchTextPanelIsOpen = ref(false);
const showFileMenuBar = ref(!isElectron());

// Hydrate remembered state synchronously (not in onMounted) so saved layout,
// zoom defaults, and developer-pane preference are available before the dock
// layout and UI-state refs are first read or rendered.
const editorEnvironment = ref(loadEditorEnvironment());
const editorPreferences = ref(loadEditorPreferences());

const statusBarIsVisible = ref(editorEnvironment.value.statusBarIsVisible);
const layoutResetCounter = ref(0);
const paneVisibility = ref(
  createInitialPaneVisibility(editorEnvironment.value, editorPreferences.value),
);
const editorPreferencesHydrated = ref(false);
const isDevelopment = ref(import.meta.env.DEV);
const isBrowser = ref(!isElectron());
const libraryHome = useLibraryHome();
const isLoading = ref(true);
const isDraggingPdf = ref(false);
let pdfDragDepth = 0;
// Whether an export or print job is rendering the pages.
const printMode = ref(false);
const browserPrintWarning = useTemplateRef<HTMLElement>('browserPrintWarning');
const canUndo = ref(false);
const canRedo = ref(false);
let unsubscribeHistory: (() => void) | undefined;
const developerPaneOpenSections = computed({
  get: () => accordionStateFor('developer'),
  set: (value: string[]) => setAccordionState('developer', value),
});
const propertiesPaneOpenSections = computed({
  get: () => accordionStateFor('properties'),
  set: (value: string[]) => setAccordionState('properties', value),
});
const workspaces = ref<Workspace[]>([]);
const selectedWorkspaceValue = ref(new Workspace());
const recoverySnapshotTimers = new Map<string, number>();
const recoveryCandidates = ref<RecoveryCandidateArgs[]>([]);
const recoveryDialogIsOpen = ref(false);
const tabs = ref<Tab[]>([]);
const contextMenuWorkspaceId = ref<string | null>(null);
const scoreContextMenuTarget = ref<ScoreElement | null>(null);
const scoreMenuPointerDownInside = ref(false);
const pages = ref<Page[]>([]);
const currentPageNumber = ref(0);
const modeKeyDialogIsOpen = ref(false);
const syllablePositioningDialogIsOpen = ref(false);
const playbackSettingsDialogIsOpen = ref(false);
const pageSetupDialogIsOpen = ref(false);
const paragraphStylesDialogIsOpen = ref(false);
const paragraphStylesDialogSelectedStyleId = ref<string>(
  BUILT_IN_PARAGRAPH_STYLE_IDS.DefaultText,
);
const documentPropertiesDialogIsOpen = ref(false);
const contextMenuFootnoteId = ref<string | null>(null);
const editorPreferencesDialogIsOpen = ref(false);
const aboutDialogIsOpen = ref(false);
const mcpSetupDialogIsOpen = ref(false);
const exportDialogIsOpen = ref(false);
const exportFormat = ref(ExportFormat.PNG);
interface ClipboardState {
  footnotes: Footnote[];
  elements: ScoreElement[];
  paragraphStyleIds: string[];
  paragraphStyles: ParagraphStyle[];
}

interface ClipboardFormatState<T> {
  format: Partial<T> | null;
  paragraphStyleIds: string[];
  paragraphStyles: ParagraphStyle[];
}

const clipboard = ref<ClipboardState>({
  footnotes: [],
  elements: [],
  paragraphStyleIds: [],
  paragraphStyles: [],
});
const formatType = ref<ElementType | null>(null);
const textBoxFormat = ref<ClipboardFormatState<TextBoxElement>>({
  format: null,
  paragraphStyleIds: [],
  paragraphStyles: [],
});
const noteFormat = ref<ClipboardFormatState<NoteElement>>({
  format: null,
  paragraphStyleIds: [],
  paragraphStyles: [],
});
const richTextBoxCalculation = ref(false);
const richTextBoxCalculationCount = ref(0);
const textBoxCalculation = ref(false);
const textBoxCalculationCount = ref(0);
const fonts = ref<string[]>([]);
const toolbarInnerNeume = ref<NeumeSelection>(NeumeSelection.Primary);
const toolbarMartyriaLayoutRevision = ref(0);
const keyboardModifier = ref<string | null>(null);
const audioElement = ref<ScoreElement | null>(null);
const playbackEvents = ref<PlaybackSequenceEvent[]>([]);
const playbackTimeInterval = ref<ReturnType<typeof setInterval> | null>(null);
const audioOptions = reactive(createPlaybackOptions());
const byzHtmlExporter = new ByzHtmlExporter();
const exportInProgress = ref(false);
let pdfExportInProgress = false;
let nativePrintInProgress = false;
let browserPrintPrepared = false;

const ckeditorLanguage = computed(() => {
  return (
    resolveLanguagePreference(
      editorPreferences.value.language,
      navigator.language,
    ) ?? 'en'
  );
});

const inspectorContext = computed<InspectorContext>(() => {
  const currentSelectedElement = selectedElement.value;
  const currentSelectedElementForNeumeToolbar =
    selectedElementForNeumeToolbar.value;
  const currentSelectedElementType = currentSelectedElement?.elementType;
  const currentSelectedAnnotation =
    selectedWorkspace.value.selectedAnnotationElement;

  if (currentSelectedAnnotation != null) {
    return { kind: 'annotation', element: currentSelectedAnnotation };
  }

  if (selectedTextBoxElement.value != null) {
    return {
      kind: 'text-box',
      element: selectedTextBoxElement.value,
      source:
        currentSelectedElement === selectedTextBoxElement.value
          ? 'score'
          : 'header-footer',
    };
  }

  if (selectedRichTextBoxElement.value != null) {
    return {
      kind: 'rich-text-box',
      element: selectedRichTextBoxElement.value,
      footnoteBody: footnoteBodyElements.value.has(
        selectedRichTextBoxElement.value,
      ),
      source:
        currentSelectedElement === selectedRichTextBoxElement.value
          ? 'score'
          : 'header-footer',
    };
  }

  if (
    currentSelectedElement != null &&
    currentSelectedElementType === ElementType.DropCap &&
    isDropCapElement(currentSelectedElement)
  ) {
    return { kind: 'drop-cap', element: currentSelectedElement };
  }

  if (
    currentSelectedElement != null &&
    currentSelectedElementType === ElementType.ImageBox &&
    isImageBoxElement(currentSelectedElement)
  ) {
    return { kind: 'image-box', element: currentSelectedElement };
  }

  if (selectedLyrics.value != null) {
    return { kind: 'lyrics', element: selectedLyrics.value };
  }

  if (
    currentSelectedElement != null &&
    currentSelectedElementType === ElementType.ModeKey &&
    isModeKeyElement(currentSelectedElement)
  ) {
    return { kind: 'mode-key', element: currentSelectedElement };
  }

  if (
    currentSelectedElement != null &&
    currentSelectedElementForNeumeToolbar != null &&
    isSyllableElement(currentSelectedElementForNeumeToolbar)
  ) {
    return { kind: 'neume', element: currentSelectedElementForNeumeToolbar };
  }

  if (
    currentSelectedElement != null &&
    currentSelectedElementType === ElementType.Martyria &&
    isMartyriaElement(currentSelectedElement)
  ) {
    return { kind: 'martyria', element: currentSelectedElement };
  }

  if (
    currentSelectedElement != null &&
    currentSelectedElementType === ElementType.Tempo &&
    isTempoElement(currentSelectedElement)
  ) {
    return { kind: 'tempo', element: currentSelectedElement };
  }

  return { kind: 'none' };
});

const canSelectedMartyriaAuto = computed(() => {
  if (inspectorContext.value.kind !== 'martyria') {
    return true;
  }
  const index = activeElements.value.indexOf(inspectorContext.value.element);
  return hasPrecedingPitchContext(
    activeElements.value,
    index < 0 ? 0 : index,
    !isMainStaff.value,
  );
});

const selectedWorkspaceId = computed({
  get: () => {
    return selectedWorkspace.value.id;
  },
  set: (value: string) => {
    selectedWorkspace.value =
      (workspaces.value.find((x) => x.id === value) as Workspace) ??
      new Workspace();
  },
});

const rtl = computed(() => {
  return score.value.pageSetup.melkiteRtl;
});

const selectedWorkspace = computed({
  get: () => {
    return selectedWorkspaceValue.value as Workspace;
  },
  set: (value: Workspace) => {
    flushPendingRichTextEditors(selectedWorkspace.value);
    flushLyricsAssignment(selectedWorkspace.value);

    // Save the scroll position
    const pageBackgroundElement = pageBackgroundRef.value;

    if (pageBackgroundElement != null) {
      selectedWorkspace.value.scrollLeft = pageBackgroundElement.scrollLeft;
      selectedWorkspace.value.scrollTop = pageBackgroundElement.scrollTop;
    }

    cancelDragSelection();
    const previous = selectedWorkspaceValue.value;
    selectedWorkspaceValue.value = value;
    observeSelectedHistory();
    try {
      save();
    } catch (error) {
      // Selecting lays the workspace out. If that throws, keep the previous
      // workspace selected so the editor never shows one that cannot render.
      // Reselecting the same workspace would only fail again;
      // selectWorkspaceOrRestore restores it and lays it out.
      if (previous !== value) {
        selectedWorkspaceValue.value = previous;
        observeSelectedHistory();
        try {
          save();
        } catch (rollbackError) {
          // Report the selection failure, not this one.
          console.error(rollbackError);
        }
      }
      throw error;
    }

    // Scroll to the new workspace's saved scroll position
    // Use nextTick to scroll after the DOM has refreshed
    nextTick(() => {
      pageBackgroundRef.value?.scrollTo(
        selectedWorkspace.value.scrollLeft,
        selectedWorkspace.value.scrollTop,
      );

      calculatePageNumber();
    });

    stopAudio();
  },
});

const score = computed(() => {
  return selectedWorkspace.value.score;
});
const settleFootnoteReferences = computed(() =>
  needsFootnoteSettlement(score.value),
);

// Phones wrap the score to the screen instead of shrinking a printed page.
// Only the view changes. Saving, printing and exports keep the real page.
const phoneLayout = usePhoneLayout();
const phoneReflow = useLocalStorage('phoneReflow', true);
const phoneReflowScale = useLocalStorage('phoneReflowScale', 1);
const pageLayoutForced = ref(false);
const scoreAreaWidth = ref(0);
const reflowTallestBox = ref(0);
const reflowHeights = new ReflowHeights();
const reflowPageHeights = new WeakMap<Page, number>();
const reflowWidth = computed(() =>
  phoneLayout.value &&
  phoneReflow.value &&
  !printMode.value &&
  !pageLayoutForced.value &&
  scoreAreaWidth.value > 0
    ? scoreAreaWidth.value / phoneReflowScale.value
    : null,
);
const reflowActive = computed(
  () => reflowWidth.value !== null && !settleFootnoteReferences.value,
);
const viewScore = computed(() =>
  reflowActive.value
    ? withPageSetup(
        score.value,
        createReflowPageSetup(
          score.value,
          reflowWidth.value!,
          reflowTallestBox.value,
        ),
      )
    : score.value,
);
const { textBoxes: liveLayoutMeasurement } = useWorkspaceMeasurements();
const liveTextBoxMeasurement = liveLayoutMeasurement.pending;
const liveLayout = useLiveWorkspaceLayout({
  selectedWorkspace: () => selectedWorkspace.value,
  enabled: () => settleFootnoteReferences.value,
  settle: runLiveSettlement,
  measureTextBoxes: liveLayoutMeasurement.start,
  textBoxEditor: () => ({
    fonts: fonts.value,
    language: ckeditorLanguage.value,
  }),
  cancelMeasurement: liveLayoutMeasurement.cancel,
});
const { invalidate: invalidateLiveLayout, wait: awaitSettledLayout } =
  liveLayout;

const {
  updateLyricsLocked,
  updateStaffLyrics,
  flushLyricsAssignment,
  cancelLyricsAssignment,
  clearPendingLyricsAssignments,
  assignLyrics,
  extractStaffLyrics,
} = useStaffLyrics(
  selectedWorkspace,
  lyricService,
  keydownThrottleIntervalMs,
  (note, lyrics) => getLyricsComponentForElement(note)?.setInnerText(lyrics),
  save,
);
const {
  activeStaff,
  activeElements,
  allElements,
  isMainStaff,
  activateContent,
  staffForElement,
} = useStaffEditingContext(
  selectedWorkspace,
  flushPendingRichTextEditors,
  flushLyricsAssignment,
);
const {
  footnotePropertiesDialogIsOpen,
  editedFootnote,
  footnotePreviewLineElements,
  footnotePreviewNeighbors,
  openFootnoteProperties: showFootnoteProperties,
  updateFootnoteMarker,
} = useFootnoteProperties(selectedWorkspace, pages, save);
const { commitRichTextFootnotes, hasPendingFootnotePaste } =
  useRichTextFootnotes(
    selectedWorkspace,
    flushPendingRichTextEditors,
    openFootnote,
    updateRichTextBox,
    () =>
      toast.error(t(($) => $.menu.footnotes.pasteUnavailable, { ns: 'menu' })),
  );
const footnoteBodyElements = computed(
  () => new Set(score.value.footnotes.flatMap((body) => body.staff.elements)),
);

const resizableRichTextBoxElements = computed(() => {
  return allElements.value.filter(
    (x) =>
      x.elementType === ElementType.RichTextBox &&
      !(x as RichTextBoxElement).inline,
  );
});

const resizableTextBoxElements = computed(() => {
  return allElements.value.filter(
    (x) =>
      x.elementType === ElementType.TextBox && !(x as TextBoxElement).inline,
  );
});

const lyrics = computed(() => activeStaff.value.lyrics.text);
const activeLyricsLabel = computed(() => {
  const activeId = selectedWorkspace.value.activeFootnoteId;
  if (activeId === null) {
    return t(($) => $.menu.view.lyrics, { ns: 'menu' });
  }
  const footnote = orderedFootnotes(score.value).find(
    ({ footnote }) => footnote.id === activeId,
  );
  return footnote === undefined
    ? t(($) => $.menu.view.lyrics, { ns: 'menu' })
    : t(($) => $.menu.footnotes.lyrics, {
        ns: 'menu',
        number: footnote.marker,
      });
});

const lyricsLocked = computed(() => activeStaff.value.lyrics.locked);

const isLyricsManagerOpen = computed(() => {
  return paneVisibility.value.lyrics;
});

const pageCount = computed(() => {
  return filteredPages.value.length;
});

const exportPageCount = computed(() => {
  return pages.value.filter((page) => !page.isEmpty).length;
});

const statusPageCount = computed(() => Math.max(1, pageCount.value));

const commandService = computed(() => {
  return selectedWorkspace.value.commandService;
});

const selectedElementIndex = computed(() => {
  return selectedElement.value != null
    ? activeElements.value.indexOf(selectedElement.value)
    : -1;
});

// The neume context can be an alternate-line child rather than the selected
// staff element, and only a staff element has a next element to keep with.
const canSelectedElementKeepWithNext = computed(() => {
  const context = inspectorContext.value;

  return (
    context.kind === 'neume' &&
    context.element === selectedElement.value &&
    canKeepWithNext(context.element, getNextScoreElement(context.element))
  );
});

const windowTitle = computed(() => {
  return `${getFileName(selectedWorkspace.value)} - ${
    import.meta.env.VITE_TITLE
  }`;
});

const selectedElement = computed({
  get: () => {
    return selectedWorkspace.value.selectedElement;
  },
  set: (element: ScoreElement | null) => {
    if (element != null) {
      selectedLyrics.value = null;
      selectionRange.value = null;
      selectedHeaderFooterElement.value = null;
      toolbarInnerNeume.value = NeumeSelection.Primary;

      if (
        audioService.state === AudioState.Playing &&
        score.value.staff.elements.includes(element)
      ) {
        const event = playbackEvents.value.find(
          (x) => x.elementIndex === getElementIndex(element),
        );

        if (event) {
          audioService.jumpToEvent(event);
          selectedWorkspace.value.playbackTime = event.absoluteTime;
        }
      } else if (audioService.state === AudioState.Paused) {
        stopAudio();
      }
    }

    if (
      selectedWorkspace.value.selectedAlternateLineElement != null &&
      selectedWorkspace.value.selectedAlternateLineElement.elements.length === 0
    ) {
      removeAlternateLine(
        selectedElement.value as NoteElement,
        selectedWorkspace.value.selectedAlternateLineElement,
        true,
      );
    }

    if (element != null) {
      activateContent(element);
    }
    selectedWorkspace.value.selectedElement = element;
    selectedWorkspace.value.selectedAnnotationElement = null;
    selectedWorkspace.value.selectedAlternateLineElement = null;
  },
});
const canCopyElementLink = computed(() => selectedElement.value?.id != null);

const selectedElementForNeumeToolbar = computed(() => {
  if (
    selectedWorkspace.value.selectedAlternateLineElement != null &&
    selectedWorkspace.value.selectedAlternateLineElement.elements.length > 0
  ) {
    return selectedWorkspace.value.selectedAlternateLineElement.elements[
      selectedWorkspace.value.selectedAlternateLineElement.elements.length - 1
    ];
  }
  return selectedWorkspace.value.selectedElement;
});

const previousElementOnLine = computed(() => {
  const index = selectedElementIndex.value;

  if (index - 1 < 0) {
    return null;
  }

  return activeElements.value[index - 1].line === selectedElement.value?.line
    ? activeElements.value[index - 1]
    : null;
});

const nextElementOnLine = computed(() => {
  const index = selectedElementIndex.value;

  if (index + 1 >= activeElements.value.length - 1) {
    return null;
  }

  return activeElements.value[index + 1].line === selectedElement.value?.line
    ? activeElements.value[index + 1]
    : null;
});

const showDeveloperPanels = computed(
  () => editorPreferences.value.showDeveloperPanels,
);

const overlaysEnabled = computed(() => editorPreferences.value.overlaysEnabled);

const printOverlays = computed(() => editorPreferences.value.printOverlays);

const showGuides = computed(() => editorPreferences.value.showGuides);

const showAdjustmentRatios = computed(
  () => editorPreferences.value.showAdjustmentRatios,
);

const showAnonymousBoxes = computed(
  () => editorPreferences.value.showAnonymousBoxes,
);

const showElementBoxes = computed(
  () => editorPreferences.value.showElementBoxes,
);

const showInkBoundingBoxes = computed(
  () => editorPreferences.value.showInkBoundingBoxes,
);

const showGlueWidths = computed(() => editorPreferences.value.showGlueWidths);

const showLyricBaselines = computed(
  () => editorPreferences.value.showLyricBaselines,
);

const showLyricBoundingBoxes = computed(
  () => editorPreferences.value.showLyricBoundingBoxes,
);

const showNeumeBoundingBoxes = computed(
  () => editorPreferences.value.showNeumeBoundingBoxes,
);

const showCollisionRegions = computed(
  () => editorPreferences.value.showCollisionRegions,
);

const pageOverlaySettings = computed<ScoreOverlaySettings>(() => ({
  showDeveloperPanels: showDeveloperPanels.value,
  overlaysEnabled: overlaysEnabled.value,
  printOverlays: printOverlays.value,
  showGuides: showGuides.value,
  showAdjustmentRatios: showAdjustmentRatios.value,
  showAnonymousBoxes: showAnonymousBoxes.value,
  showElementBoxes: showElementBoxes.value,
  showInkBoundingBoxes: showInkBoundingBoxes.value,
  showGlueWidths: showGlueWidths.value,
  showLyricBaselines: showLyricBaselines.value,
  showLyricBoundingBoxes: showLyricBoundingBoxes.value,
  showNeumeBoundingBoxes: showNeumeBoundingBoxes.value,
  showCollisionRegions: showCollisionRegions.value,
}));

const shouldCollectLayoutDiagnostics = computed(
  () => showDeveloperPanels.value,
);

const selectedLyrics = computed({
  get: () => {
    return selectedWorkspace.value.selectedLyrics;
  },
  set: (element: NoteElement | null) => {
    if (element != null) {
      selectedElement.value = null;
      selectedHeaderFooterElement.value = null;
      selectionRange.value = null;
    }

    if (element != null) {
      activateContent(element);
    }
    selectedWorkspace.value.selectedLyrics = element;
  },
});

const selectedHeaderFooterElement = computed({
  get: () => {
    return selectedWorkspace.value.selectedHeaderFooterElement;
  },
  set: (element: ScoreElement | null) => {
    if (element != null) {
      selectedElement.value = null;
      selectedLyrics.value = null;
      selectionRange.value = null;
    }

    selectedWorkspace.value.selectedHeaderFooterElement = element;
  },
});

const selectedTextBoxElement = computed(() => {
  const currentSelectedElement =
    selectedElement.value || selectedHeaderFooterElement.value;

  return currentSelectedElement != null &&
    isTextBoxElement(currentSelectedElement)
    ? (currentSelectedElement as TextBoxElement)
    : null;
});

const selectedRichTextBoxElement = computed(() => {
  const currentSelectedElement =
    selectedElement.value || selectedHeaderFooterElement.value;

  return currentSelectedElement != null &&
    isRichTextBoxElement(currentSelectedElement)
    ? (currentSelectedElement as RichTextBoxElement)
    : null;
});

const developerSelectedElement = computed(
  () =>
    selectedElement.value ??
    selectedLyrics.value ??
    selectedHeaderFooterElement.value,
);

const developerNextElementOnLine = computed(() => {
  const element = developerSelectedElement.value;

  if (element == null) {
    return null;
  }

  const index = activeElements.value.indexOf(element);

  if (index < 0 || index + 1 >= activeElements.value.length) {
    return null;
  }

  return activeElements.value[index + 1].line === element.line
    ? activeElements.value[index + 1]
    : null;
});

const selectedDeveloperLine = computed(() => {
  const element = developerSelectedElement.value;

  if (element == null || element.page <= 0 || element.line <= 0) {
    return null;
  }

  return pages.value[element.page - 1]?.lines[element.line - 1] ?? null;
});

const selectedLineDiagnostics = computed(() =>
  shouldCollectLayoutDiagnostics.value
    ? (selectedDeveloperLine.value?.diagnostics ?? null)
    : null,
);

const developerPaneHasMissingDiagnostics = computed(() => {
  if (!shouldCollectLayoutDiagnostics.value || pages.value.length === 0) {
    return false;
  }

  return pages.value.some((page) =>
    page.lines.some((line) => line.diagnostics == null),
  );
});

function reloadDeveloperPaneDiagnostics() {
  save();
}

const overlayDiagnosticsContext = computed<OverlayDiagnosticsContext>(() =>
  LayoutService.createOverlayDiagnosticsContext(viewScore.value.pageSetup),
);

const selectedElementOverlayDiagnostics =
  computed<ElementOverlayDiagnostics | null>(() => {
    const element = developerSelectedElement.value;

    if (element == null) {
      return null;
    }

    return LayoutService.getElementOverlayDiagnostics(
      element,
      developerNextElementOnLine.value,
      viewScore.value.pageSetup,
      overlayDiagnosticsContext.value,
    );
  });

const developerPaneGeneratedItemGroups = computed(() => {
  const diagnostics = selectedLineDiagnostics.value;
  const element = developerSelectedElement.value;

  if (diagnostics == null || element == null) {
    return [];
  }

  return diagnostics.itemGroups.filter((group) => {
    return (
      group.ownerElementId === element.id &&
      group.ownerElementType === element.elementType
    );
  });
});

const developerInspectorRows = computed(() => {
  const element = developerSelectedElement.value;
  const overlayDiagnostics = selectedElementOverlayDiagnostics.value;

  if (element == null) {
    return [];
  }

  const rows = [
    { label: 'Type', value: element.elementType },
    { label: 'Page', value: `${element.page || 0}` },
    { label: 'Line', value: `${element.line || 0}` },
    { label: 'Width', value: formatDeveloperNumber(element.width) },
    { label: 'X', value: formatDeveloperNumber(element.x) },
    { label: 'Y', value: formatDeveloperNumber(element.y) },
  ];

  if (overlayDiagnostics?.glyph != null) {
    rows.push({ label: 'Glyph', value: overlayDiagnostics.glyph });
  }

  if (overlayDiagnostics?.rootNeume != null) {
    rows.push({ label: 'Root Neume', value: overlayDiagnostics.rootNeume });
  }

  if (overlayDiagnostics?.advanceBox != null) {
    rows.push({
      label: 'Advance Box',
      value: formatDeveloperPageBox(element, overlayDiagnostics.advanceBox),
    });
  }

  if (overlayDiagnostics?.inkBox != null) {
    rows.push({
      label: 'Ink BBox',
      value: formatDeveloperPageBox(element, overlayDiagnostics.inkBox),
    });
  }

  if (overlayDiagnostics?.lyricBox != null) {
    rows.push({
      label: 'Lyric BBox',
      value: formatDeveloperPageBox(element, overlayDiagnostics.lyricBox),
    });
  }

  if (overlayDiagnostics?.leftProjection != null) {
    rows.push({
      label: 'Left Projection',
      value: formatDeveloperNumber(overlayDiagnostics.leftProjection),
    });
  }

  if (overlayDiagnostics?.rightProjection != null) {
    rows.push({
      label: 'Right Projection',
      value: formatDeveloperNumber(overlayDiagnostics.rightProjection),
    });
  }

  if (overlayDiagnostics?.leftTuck != null) {
    rows.push({
      label: 'Left Tuck',
      value: formatDeveloperNumber(overlayDiagnostics.leftTuck),
    });
  }

  if (overlayDiagnostics?.rightTuck != null) {
    rows.push({
      label: 'Right Tuck',
      value: formatDeveloperNumber(overlayDiagnostics.rightTuck),
    });
  }

  if (overlayDiagnostics != null) {
    rows.push({
      label: 'Collision Boxes',
      value: formatDeveloperCollisionBoxes(
        element,
        overlayDiagnostics.collisionBoxes,
      ),
    });
  }

  return rows;
});

const selectionRange = computed({
  get: () => {
    return selectedWorkspace.value.selectionRange;
  },
  set: (value: ScoreElementSelectionRange | null) => {
    selectedWorkspace.value.selectionRange = value;
  },
});

const zoom = computed({
  get: () => {
    return selectedWorkspace.value.zoom;
  },
  set: (zoom: number) => {
    selectedWorkspace.value.zoom = zoom;
  },
});

const zoomFitMode = computed({
  get: () => {
    return selectedWorkspace.value.zoomFitMode;
  },
  set: (value: ZoomFitMode | null) => {
    selectedWorkspace.value.zoomFitMode = value;
  },
});
const canNavigateWorkspaceTabs = computed(
  () => !dialogOpen.value && tabs.value.length > 1,
);

const statusScrollPageNumber = computed(() =>
  clamp(currentPageNumber.value, 1, statusPageCount.value),
);

const statusActiveElement = computed(
  () => selectedLyrics.value ?? selectedElement.value,
);

const statusPositionElement = computed(
  () =>
    statusActiveElement.value ??
    getFirstElementForPage(statusScrollPageNumber.value),
);

const statusPageNumber = computed(() => {
  const elementPage = statusPositionElement.value?.page ?? 0;

  return elementPage > 0
    ? clamp(elementPage, 1, statusPageCount.value)
    : statusScrollPageNumber.value;
});

const statusPositionElementOnPage = computed(() => {
  const element = statusPositionElement.value;

  return element?.page === statusPageNumber.value
    ? element
    : getFirstElementForPage(statusPageNumber.value);
});

const statusSectionNumber = computed(() => {
  const element = statusActiveElement.value;

  const footnote =
    element == null
      ? undefined
      : score.value.footnotes.find((body) =>
          body.staff.elements.includes(element),
        );
  const anchor =
    footnote === undefined
      ? element
      : score.value.staff.elements.find((candidate) =>
          elementFootnoteIds(candidate).includes(footnote.id),
        );
  return anchor?.page === statusPageNumber.value
    ? getSectionNumberForElementIndex(anchor.index)
    : getSectionNumberForPage(statusPageNumber.value);
});

const statusSectionCount = computed(() => getSectionCount());

const statusContentLines = computed(() => {
  const page = filteredPages.value[statusPageNumber.value - 1];
  const element = statusPositionElementOnPage.value;
  const body =
    element == null
      ? undefined
      : page?.footnotes.find((footnote) =>
          footnote.lines.some((line) => line.elements.includes(element)),
        );
  return body?.lines ?? page?.lines ?? [];
});

const statusLinePosition = computed(() => {
  const page = filteredPages.value[statusPageNumber.value - 1];
  const lineCount = Math.max(statusContentLines.value.length, 1);
  const lineNumber =
    statusPositionElementOnPage.value?.line ??
    getFirstLineNumberForPage(page) ??
    1;

  return {
    lineNumber: clamp(lineNumber, 1, lineCount),
    lineCount,
  };
});

const statusColumnPosition = computed(() => {
  const line =
    statusContentLines.value[statusLinePosition.value.lineNumber - 1];
  const lineElements = line?.elements ?? [];
  const columnCount = Math.max(lineElements.length, 1);
  const element = statusPositionElementOnPage.value;
  const elementIndex = element != null ? lineElements.indexOf(element) : -1;

  return {
    columnNumber: elementIndex >= 0 ? elementIndex + 1 : 1,
    columnCount,
  };
});

const statusNeumeNoteDisplay = computed(() => {
  if (inspectorContext.value.kind !== 'neume') {
    return '';
  }

  return inspectorContext.value.element.scaleNotes
    .filter((note) => note != null)
    .map((note) => t(getNoteLabelSelector(note), { ns: 'model' }))
    .join(' - ');
});

const entryMode = computed({
  get: () => {
    return selectedWorkspace.value.entryMode;
  },
  set: (value: EntryMode) => {
    selectedWorkspace.value.entryMode = value;
  },
});

const currentFilePath = computed({
  get: () => {
    return selectedWorkspace.value.filePath;
  },
  set: (path: string | null) => {
    selectedWorkspace.value.filePath = path;
  },
});

const hasUnsavedChanges = computed(
  () => selectedWorkspace.value.hasUnsavedChanges,
);

function getPageStyle(page: Page) {
  const { pageSetup } = viewScore.value;
  const pageHeight = reflowActive.value
    ? (reflowPageHeights.get(toRaw(page)) ?? pageSetup.pageHeight)
    : pageSetup.pageHeight;
  return {
    minWidth: withZoom(pageSetup.pageWidth),
    maxWidth: withZoom(pageSetup.pageWidth),
    width: withZoom(pageSetup.pageWidth),
    height: withZoom(pageHeight),
    minHeight: withZoom(pageHeight),
    maxHeight: withZoom(pageHeight),
    overflow: page.footnoteOverflow ? 'visible' : undefined,
    marginBottom: page.footnoteOverflow
      ? withZoom(page.footnoteOverflowBottom - pageHeight + 20)
      : undefined,
  } as StyleValue;
}

const pageVisibilityIntersection = computed(() => {
  // look ahead/behind 1 page
  const margin = viewScore.value.pageSetup.pageHeight * zoom.value;

  return {
    root: pageBackgroundRef.value,
    rootMargin: `${margin}px 0px ${margin}px 0px`,
  } as IntersectionObserver;
});

const activeDialog = computed(
  () =>
    [
      { name: 'mode_key', open: modeKeyDialogIsOpen.value },
      { name: 'page_setup', open: pageSetupDialogIsOpen.value },
      { name: 'paragraph_styles', open: paragraphStylesDialogIsOpen.value },
      {
        name: 'document_properties',
        open: documentPropertiesDialogIsOpen.value,
      },
      { name: 'playback_settings', open: playbackSettingsDialogIsOpen.value },
      {
        name: 'syllable_positioning',
        open: syllablePositioningDialogIsOpen.value,
      },
      {
        name: 'footnote_properties',
        open: footnotePropertiesDialogIsOpen.value,
      },
      { name: 'export', open: exportDialogIsOpen.value },
      { name: 'preferences', open: editorPreferencesDialogIsOpen.value },
      { name: 'about', open: aboutDialogIsOpen.value },
      { name: 'mcp_setup', open: mcpSetupDialogIsOpen.value },
    ].find((dialog) => dialog.open)?.name ?? null,
);
const dialogOpen = computed(() => activeDialog.value !== null);

const filteredPages = computed(() => {
  return printMode.value ? pages.value.filter((x) => !x.isEmpty) : pages.value;
});

const runningMarkerPageMetadata = computed(() =>
  resolveRunningMarkerPageMetadata(filteredPages.value),
);

provide(
  editorPreferencesKey,
  computed(() => editorPreferences.value),
);

const throttled = {
  moveToPreviousLyricBox: throttle(
    keydownThrottleIntervalMs,
    moveToPreviousLyricBox,
  ),
  moveToNextLyricBox: throttle(keydownThrottleIntervalMs, moveToNextLyricBox),
  moveLeft: throttle(keydownThrottleIntervalMs, moveLeft),
  moveRight: throttle(keydownThrottleIntervalMs, moveRight),
  moveSelectionLeft: throttle(keydownThrottleIntervalMs, moveSelectionLeft),
  moveSelectionRight: throttle(keydownThrottleIntervalMs, moveSelectionRight),
  deleteSelectedElement: throttle(
    keydownThrottleIntervalMs,
    deleteSelectedElement,
  ),
  deletePreviousElement: throttle(
    keydownThrottleIntervalMs,
    deletePreviousElement,
  ),
  onFileMenuUndo: throttle(keydownThrottleIntervalMs, onFileMenuUndo),
  onFileMenuRedo: throttle(keydownThrottleIntervalMs, onFileMenuRedo),
  onCutScoreElements: throttle(keydownThrottleIntervalMs, onCutScoreElements),
  onCopyScoreElements: throttle(keydownThrottleIntervalMs, onCopyScoreElements),
  onFileMenuCopyAsHtml: throttle(
    keydownThrottleIntervalMs,
    onFileMenuCopyAsHtml,
  ),
  onPasteScoreElements: throttle(
    keydownThrottleIntervalMs,
    onPasteScoreElements,
  ),
  onSelectAllScoreElements: throttle(
    keydownThrottleIntervalMs,
    onSelectAllScoreElements,
  ),
  addQuantitativeNeume: throttle(
    keydownThrottleIntervalMs,
    addQuantitativeNeume,
  ),
  addTempo: throttle(keydownThrottleIntervalMs, addTempo),
  addAutoMartyria: throttle(keydownThrottleIntervalMs, addAutoMartyria),
  updateNoteAndSave: throttle(keydownThrottleIntervalMs, updateNoteAndSave),
  setKlasma: throttle(keydownThrottleIntervalMs, setKlasma),
  setGorgon: throttle(keydownThrottleIntervalMs, setGorgon),
  setSecondaryGorgon: throttle(keydownThrottleIntervalMs, setSecondaryGorgon),
  setFthoraNote: throttle(keydownThrottleIntervalMs, setFthoraNote),
  setFthoraMartyria: throttle(keydownThrottleIntervalMs, setFthoraMartyria),
  setMartyriaTempo: throttle(keydownThrottleIntervalMs, setMartyriaTempo),
  setAccidental: throttle(keydownThrottleIntervalMs, setAccidental),
  setTimeNeume: throttle(keydownThrottleIntervalMs, setTimeNeume),
  setMeasureNumber: throttle(keydownThrottleIntervalMs, setMeasureNumber),
  setMeasureBarNote: throttle(keydownThrottleIntervalMs, setMeasureBarNote),
  setMeasureBarMartyria: throttle(
    keydownThrottleIntervalMs,
    setMeasureBarMartyria,
  ),
  setIson: throttle(keydownThrottleIntervalMs, setIson),
  setTie: throttle(keydownThrottleIntervalMs, setTie),
  setVocalExpression: throttle(keydownThrottleIntervalMs, setVocalExpression),
  updateMartyria: throttle(keydownThrottleIntervalMs, updateMartyria),
  onEditorViewportResize: throttle(250, onEditorViewportResize),
  onScroll: throttle(250, onScroll),
};
const saveDebounced = debounce(250, save);
// Refine the published layout with uncommitted rich-text content, without
// republishing the committed content first.
const refineLayoutDebounced = debounce(250, () =>
  liveLayout.refresh(selectedWorkspace.value),
);
const ZOOM_WHEEL_DELTA_THRESHOLD = 80;
const ZOOM_WHEEL_DELTA_RESET_DELAY_MS = 200;
let zoomWheelDelta = 0;
let zoomWheelResetTimeout: number | null = null;

if (isDevelopment.value) {
  for (const [key, val] of Object.entries(throttled)) {
    if (val == null) {
      throw new Error(`Missing initialization for throttled method '${key}'`);
    }
  }
}

watch(zoom, () => {
  document.documentElement.style.setProperty('--zoom', zoom.value.toString());
});
watch(zoomFitMode, commitReflowZoom);

watch(
  () => [
    zoomFitMode.value,
    viewScore.value.pageSetup.pageWidth,
    score.value.pageSetup.pageHeight,
    score.value.pageSetup.innerPageWidth,
    score.value.pageSetup.leftMargin,
    score.value.pageSetup.rightMargin,
    score.value.pageSetup.facingPages,
    score.value.pageSetup.direction,
    score.value.pageSetup.firstPageNumber,
  ],
  () => {
    if (zoomFitMode.value != null) {
      nextTick(performZoomToFit);
    }
  },
  { flush: 'post' },
);

watch(
  () => getCurrentPhysicalPageNumber(),
  () => {
    if (zoomFitMode.value === 'text-width') {
      alignZoomFitScroll(zoomFitMode.value, zoom.value);
    }
  },
  { flush: 'post' },
);

watch(
  [selectedWorkspace, currentFilePath],
  ([workspace, path], [previousWorkspace, previousPath]) => {
    window.document.title = windowTitle.value;

    // Tab switches already lay out the new workspace. A rename can change
    // the measured height of headers and footers that use filename tokens.
    if (
      workspace === previousWorkspace &&
      path !== previousPath &&
      settleFootnoteReferences.value
    ) {
      save();
    }
  },
);

watch(selectedWorkspaceId, () => {
  window.document.title = windowTitle.value;

  if (paneVisibility.value.lyrics) {
    initializeStaffLyricsPane();
  }
});

// Keep this before the annotation post-flush watcher; handoff focus depends on declaration order.
watch(
  selectedRichTextBoxElement,
  (element) => {
    if (element == null) {
      clearActiveEditor();
      clearPreferredRichTextBoxFocusTarget();
      return;
    }

    if (preferredRichTextBoxFocusTarget.value?.element !== element) {
      clearPreferredRichTextBoxFocusTarget();
    }

    if (!isActiveEditorForOwner(element)) {
      focusSelectedRichTextBoxEditor(element);
    }
  },
  { flush: 'post' },
);

// Keep previous-annotation cleanup owner-scoped so handoff does not clear a new rich-text editor.
watch(
  () => selectedWorkspace.value.selectedAnnotationElement,
  (annotation, previousAnnotation) => {
    if (previousAnnotation != null) {
      clearActiveEditor(previousAnnotation);
    }

    if (annotation != null && !isActiveEditorForOwner(annotation)) {
      // Single-click selection should not enter annotation editing; double-click
      // and new empty annotations manage their own focus paths.
      clearActiveEditor();
    }
  },
  { flush: 'post' },
);

watch(
  paneVisibility,
  () => {
    const visibility: WorkspacePaneVisibility = {
      ...paneVisibility.value,
    };

    EventBus.$emit(IpcRendererChannels.SetWorkspacePaneVisibility, visibility);
  },
  { deep: true, immediate: true },
);

watch(
  canCopyElementLink,
  (enabled) => {
    EventBus.$emit(IpcRendererChannels.SetCopyElementLinkEnabled, enabled);
  },
  { immediate: true },
);

watch(
  canNavigateWorkspaceTabs,
  (enabled) => {
    EventBus.$emit(
      IpcRendererChannels.SetWorkspaceTabNavigationEnabled,
      enabled,
    );
  },
  { immediate: true },
);

watch(
  statusBarIsVisible,
  (visible) => {
    EventBus.$emit(IpcRendererChannels.SetStatusBarVisibility, visible);
  },
  { immediate: true },
);

watch(statusBarIsVisible, (visible) => {
  editorEnvironment.value.statusBarIsVisible = visible;
  saveEditorEnvironment();
});

watch(
  () =>
    ({
      zoom: zoom.value,
      zoomFitMode: zoomFitMode.value,
    }) as WorkspaceZoomState,
  (state) => {
    EventBus.$emit(IpcRendererChannels.SetWorkspaceZoomState, state);
  },
  { immediate: true },
);

watch(isLyricsManagerOpen, (isOpen, wasOpen) => {
  if (isOpen && !wasOpen) {
    initializeStaffLyricsPane();
  }
});

watch(hasUnsavedChanges, () => {
  window.document.title = windowTitle.value;
});

watch(playbackSettingsDialogIsOpen, (isOpen, wasOpen) => {
  if (!isOpen && wasOpen) {
    saveAudioOptions();
  }
});

function onLayoutFontsChanged() {
  liveLayout.clearMeasurements();
  invalidateLiveLayout();
  saveDebounced();
}
onBeforeUnmount(() => {
  saveDebounced.cancel();
  refineLayoutDebounced.cancel();
  document.fonts.removeEventListener('loadingdone', onLayoutFontsChanged);
  document.fonts.removeEventListener('loadingerror', onLayoutFontsChanged);
});
onMounted(() => {
  document.fonts.addEventListener('loadingdone', onLayoutFontsChanged);
  document.fonts.addEventListener('loadingerror', onLayoutFontsChanged);
  const savedAudioOptions = localStorage.getItem('audioOptionsDefault');

  if (savedAudioOptions != null) {
    Object.assign(
      audioOptions,
      createPlaybackOptions(JSON.parse(savedAudioOptions)),
    );

    // -Infinity is not valid JSON, so it is serialized as null.
    // Deserialize as -Infinity
    audioOptions.volumeIson = audioOptions.volumeIson ?? -Infinity;
    audioOptions.volumeMelody = audioOptions.volumeMelody ?? -Infinity;
  }

  syncDeveloperPanelsFromPreferencesOnStartup();
  editorPreferencesHydrated.value = true;

  window.addEventListener('keydown', onKeydown);
  window.addEventListener('dragenter', onWindowDragEnter);
  window.addEventListener('dragover', onWindowDragOver);
  window.addEventListener('dragleave', onWindowDragLeave);
  window.addEventListener('drop', onWindowDrop);
  window.addEventListener('keyup', onKeyup);
  window.addEventListener('resize', throttled.onEditorViewportResize);

  if (pageBackgroundRef.value != null) {
    observePageBackgroundResize(pageBackgroundRef.value, () => {
      updateScoreAreaWidth();
      throttled.onEditorViewportResize();
    });
    updateScoreAreaWidth();
  }

  if (workspaceTabStripRef.value != null) {
    observeWorkspaceTabStripResize(workspaceTabStripRef.value, () => {
      scheduleWorkspaceTabLayout();
    });
    scheduleWorkspaceTabLayout();
  }

  EventBus.$on(IpcMainChannels.CloseWorkspaces, onCloseWorkspaces);
  EventBus.$on(IpcMainChannels.CloseApplication, onCloseApplication);

  EventBus.$on(IpcMainChannels.FileMenuNewScore, onFileMenuNewScore);
  EventBus.$on(LibraryEvents.Open, onLibraryOpen);
  EventBus.$on(LibraryEvents.New, onLibraryNew);
  EventBus.$on(LibraryEvents.Renamed, onLibraryRenamed);
  EventBus.$on(LibraryEvents.Deleted, onLibraryDeleted);
  EventBus.$on(IpcMainChannels.FileMenuOpenScore, onFileMenuOpenScore);
  EventBus.$on(IpcMainChannels.FileMenuPrint, onFileMenuPrint);
  EventBus.$on(IpcMainChannels.FileMenuSave, onFileMenuSave);
  EventBus.$on(IpcMainChannels.FileMenuSaveAs, onFileMenuSaveAs);
  EventBus.$on(IpcMainChannels.FileMenuPageSetup, onFileMenuPageSetup);
  EventBus.$on(
    IpcMainChannels.FileMenuParagraphStyles,
    onFileMenuParagraphStyles,
  );
  EventBus.$on(
    IpcMainChannels.FileMenuDocumentProperties,
    onFileMenuDocumentProperties,
  );
  EventBus.$on(IpcMainChannels.FileMenuImportOcr, onFileMenuImportOcr);
  EventBus.$on(IpcMainChannels.FileMenuImportPdf, onFileMenuImportPdf);
  EventBus.$on(IpcMainChannels.FileMenuExportAsPdf, onFileMenuExportAsPdf);
  EventBus.$on(IpcMainChannels.FileMenuExportAsHtml, onFileMenuExportAsHtml);
  EventBus.$on(
    IpcMainChannels.FileMenuExportAsMusicXml,
    onFileMenuExportAsMusicXml,
  );
  EventBus.$on(IpcMainChannels.FileMenuExportAsLatex, onFileMenuExportAsLatex);
  EventBus.$on(IpcMainChannels.FileMenuExportAsImage, onFileMenuExportAsImage);
  EventBus.$on(IpcMainChannels.FileMenuUndo, onFileMenuUndo);
  EventBus.$on(IpcMainChannels.FileMenuRedo, onFileMenuRedo);
  EventBus.$on(IpcMainChannels.FileMenuCut, onFileMenuCut);
  EventBus.$on(IpcMainChannels.FileMenuCopy, onFileMenuCopy);
  EventBus.$on(IpcMainChannels.FileMenuCopyAsHtml, onFileMenuCopyAsHtml);
  EventBus.$on(IpcMainChannels.FileMenuCopyFormat, onFileMenuCopyFormat);
  EventBus.$on(IpcMainChannels.FileMenuPaste, onFileMenuPaste);
  EventBus.$on(
    IpcMainChannels.FileMenuPasteWithLyrics,
    onFileMenuPasteWithLyrics,
  );
  EventBus.$on(IpcMainChannels.FileMenuSelectAll, onFileMenuSelectAll);
  EventBus.$on(IpcMainChannels.FileMenuPasteFormat, onFileMenuPasteFormat);
  EventBus.$on(IpcMainChannels.FileMenuFind, onFileMenuFind);
  EventBus.$on(
    IpcMainChannels.FileMenuWindowPreviousTab,
    onFileMenuWindowPreviousTab,
  );
  EventBus.$on(IpcMainChannels.FileMenuWindowNextTab, onFileMenuWindowNextTab);
  EventBus.$on(
    IpcMainChannels.FileMenuViewPaneVisibility,
    onFileMenuViewPaneVisibility,
  );
  EventBus.$on(
    IpcMainChannels.FileMenuViewStatusBarVisibility,
    onFileMenuViewStatusBarVisibility,
  );
  EventBus.$on(
    IpcMainChannels.FileMenuViewResetLayout,
    onFileMenuViewResetLayout,
  );
  EventBus.$on(IpcMainChannels.FileMenuViewZoom, onFileMenuViewZoom);
  EventBus.$on(IpcMainChannels.FileMenuPreferences, onFileMenuPreferences);
  EventBus.$on(IpcMainChannels.OpenAboutDialog, onOpenAboutDialog);
  EventBus.$on(IpcMainChannels.OpenMcpSetupDialog, onOpenMcpSetupDialog);
  EventBus.$on(
    IpcMainChannels.FileMenuInsertAnnotation,
    onFileMenuInsertAnnotation,
  );
  EventBus.$on(
    IpcMainChannels.FileMenuInsertAlternateLine,
    onFileMenuInsertAlternateLine,
  );
  EventBus.$on(IpcMainChannels.FileMenuInsertTextBox, onFileMenuInsertTextBox);
  EventBus.$on(
    IpcMainChannels.FileMenuInsertRichTextBox,
    onFileMenuInsertRichTextBox,
  );
  EventBus.$on(IpcMainChannels.FileMenuInsertModeKey, onFileMenuInsertModeKey);
  EventBus.$on(
    IpcMainChannels.FileMenuInsertDropCapBefore,
    onFileMenuInsertDropCapBefore,
  );
  EventBus.$on(
    IpcMainChannels.FileMenuInsertDropCapAfter,
    onFileMenuInsertDropCapAfter,
  );
  EventBus.$on(IpcMainChannels.FileMenuInsertImage, onFileMenuInsertImage);
  EventBus.$on(IpcMainChannels.FileMenuInsertHeader, onFileMenuInsertHeader);
  EventBus.$on(IpcMainChannels.FileMenuInsertFooter, onFileMenuInsertFooter);
  EventBus.$on(
    IpcMainChannels.FileMenuEditCopyElementLink,
    onFileMenuEditCopyElementLink,
  );
  EventBus.$on(
    IpcMainChannels.FileMenuGenerateTestFile,
    onFileMenuGenerateTestFile,
  );

  EventBus.$on(AudioServiceEventNames.EventPlay, onAudioServiceEventPlay);

  EventBus.$on(AudioServiceEventNames.Stop, onAudioServiceStop);
  observeSelectedHistory();
});

onBeforeUnmount(() => {
  unsubscribeHistory?.();

  // Remove the debugging variable from window
  (window as any)._editor = undefined;

  if (workspaceTabLayoutFrameId != null) {
    window.cancelAnimationFrame(workspaceTabLayoutFrameId);
    workspaceTabLayoutFrameId = null;
  }
  workspaceTabLayoutPending = false;
  recoverySnapshotTimers.forEach((timer) => window.clearTimeout(timer));
  recoverySnapshotTimers.clear();

  window.removeEventListener('keydown', onKeydown);
  window.removeEventListener('dragenter', onWindowDragEnter);
  window.removeEventListener('dragover', onWindowDragOver);
  window.removeEventListener('dragleave', onWindowDragLeave);
  window.removeEventListener('drop', onWindowDrop);
  window.removeEventListener('keyup', onKeyup);
  window.removeEventListener('resize', throttled.onEditorViewportResize);
  clearZoomWheelDeltaReset();
  saveEditorEnvironment();

  EventBus.$off(IpcMainChannels.CloseWorkspaces, onCloseWorkspaces);
  EventBus.$off(IpcMainChannels.CloseApplication, onCloseApplication);

  EventBus.$off(IpcMainChannels.FileMenuNewScore, onFileMenuNewScore);
  EventBus.$off(LibraryEvents.Open, onLibraryOpen);
  EventBus.$off(LibraryEvents.New, onLibraryNew);
  EventBus.$off(LibraryEvents.Renamed, onLibraryRenamed);
  EventBus.$off(LibraryEvents.Deleted, onLibraryDeleted);
  EventBus.$off(IpcMainChannels.FileMenuOpenScore, onFileMenuOpenScore);
  EventBus.$off(IpcMainChannels.FileMenuPrint, onFileMenuPrint);
  EventBus.$off(IpcMainChannels.FileMenuSave, onFileMenuSave);
  EventBus.$off(IpcMainChannels.FileMenuSaveAs, onFileMenuSaveAs);
  EventBus.$off(IpcMainChannels.FileMenuPageSetup, onFileMenuPageSetup);
  EventBus.$off(
    IpcMainChannels.FileMenuParagraphStyles,
    onFileMenuParagraphStyles,
  );
  EventBus.$off(
    IpcMainChannels.FileMenuDocumentProperties,
    onFileMenuDocumentProperties,
  );
  EventBus.$off(IpcMainChannels.FileMenuExportAsPdf, onFileMenuExportAsPdf);
  EventBus.$off(IpcMainChannels.FileMenuExportAsHtml, onFileMenuExportAsHtml);
  EventBus.$off(
    IpcMainChannels.FileMenuExportAsMusicXml,
    onFileMenuExportAsMusicXml,
  );
  EventBus.$off(IpcMainChannels.FileMenuExportAsLatex, onFileMenuExportAsLatex);
  EventBus.$off(IpcMainChannels.FileMenuExportAsImage, onFileMenuExportAsImage);
  EventBus.$off(IpcMainChannels.FileMenuImportPdf, onFileMenuImportPdf);
  EventBus.$off(IpcMainChannels.FileMenuUndo, onFileMenuUndo);
  EventBus.$off(IpcMainChannels.FileMenuRedo, onFileMenuRedo);
  EventBus.$off(IpcMainChannels.FileMenuCut, onFileMenuCut);
  EventBus.$off(IpcMainChannels.FileMenuCopy, onFileMenuCopy);
  EventBus.$off(IpcMainChannels.FileMenuCopyAsHtml, onFileMenuCopyAsHtml);
  EventBus.$off(IpcMainChannels.FileMenuCopyFormat, onFileMenuCopyFormat);
  EventBus.$off(IpcMainChannels.FileMenuPaste, onFileMenuPaste);
  EventBus.$off(
    IpcMainChannels.FileMenuPasteWithLyrics,
    onFileMenuPasteWithLyrics,
  );
  EventBus.$off(IpcMainChannels.FileMenuSelectAll, onFileMenuSelectAll);
  EventBus.$off(IpcMainChannels.FileMenuPasteFormat, onFileMenuPasteFormat);
  EventBus.$off(IpcMainChannels.FileMenuFind, onFileMenuFind);
  EventBus.$off(
    IpcMainChannels.FileMenuWindowPreviousTab,
    onFileMenuWindowPreviousTab,
  );
  EventBus.$off(IpcMainChannels.FileMenuWindowNextTab, onFileMenuWindowNextTab);
  EventBus.$off(
    IpcMainChannels.FileMenuViewPaneVisibility,
    onFileMenuViewPaneVisibility,
  );
  EventBus.$off(
    IpcMainChannels.FileMenuViewStatusBarVisibility,
    onFileMenuViewStatusBarVisibility,
  );
  EventBus.$off(
    IpcMainChannels.FileMenuViewResetLayout,
    onFileMenuViewResetLayout,
  );
  EventBus.$off(IpcMainChannels.FileMenuViewZoom, onFileMenuViewZoom);
  EventBus.$off(IpcMainChannels.FileMenuPreferences, onFileMenuPreferences);
  EventBus.$off(IpcMainChannels.OpenAboutDialog, onOpenAboutDialog);
  EventBus.$off(IpcMainChannels.OpenMcpSetupDialog, onOpenMcpSetupDialog);
  EventBus.$off(
    IpcMainChannels.FileMenuInsertAnnotation,
    onFileMenuInsertAnnotation,
  );
  EventBus.$off(
    IpcMainChannels.FileMenuInsertAlternateLine,
    onFileMenuInsertAlternateLine,
  );
  EventBus.$off(IpcMainChannels.FileMenuInsertTextBox, onFileMenuInsertTextBox);
  EventBus.$off(
    IpcMainChannels.FileMenuInsertRichTextBox,
    onFileMenuInsertRichTextBox,
  );
  EventBus.$off(IpcMainChannels.FileMenuInsertModeKey, onFileMenuInsertModeKey);
  EventBus.$off(
    IpcMainChannels.FileMenuInsertDropCapBefore,
    onFileMenuInsertDropCapBefore,
  );
  EventBus.$off(
    IpcMainChannels.FileMenuInsertDropCapAfter,
    onFileMenuInsertDropCapAfter,
  );
  EventBus.$off(IpcMainChannels.FileMenuInsertImage, onFileMenuInsertImage);
  EventBus.$off(IpcMainChannels.FileMenuInsertHeader, onFileMenuInsertHeader);
  EventBus.$off(IpcMainChannels.FileMenuInsertFooter, onFileMenuInsertFooter);
  EventBus.$off(
    IpcMainChannels.FileMenuEditCopyElementLink,
    onFileMenuEditCopyElementLink,
  );
  EventBus.$off(
    IpcMainChannels.FileMenuGenerateTestFile,
    onFileMenuGenerateTestFile,
  );

  EventBus.$off(AudioServiceEventNames.EventPlay, onAudioServiceEventPlay);

  EventBus.$off(AudioServiceEventNames.Stop, onAudioServiceStop);

  clearPendingLyricsAssignments();

  audioService.dispose();
});

async function initialize() {
  // Attach a small debugging surface without relying on the component proxy.
  (window as any)._editor = {
    elements: activeElements,
    score,
    selectedElement,
    selectedWorkspace,
    workspaces,
  };

  try {
    const fontLoader = (document as any).fonts;

    const loadSystemFontsPromise = fontCatalog
      .init()
      .then(() => (fonts.value = fontCatalog.systemFamilies()));
    const bundledFontLoadPromises = getBundledFontLoadDescriptors().map(
      (descriptor) => fontLoader.load(descriptor),
    );

    // Must load all bundled faces before loading any documents, otherwise the
    // first text measurements can use fallback metrics.
    await Promise.all([
      loadSystemFontsPromise,
      ...bundledFontLoadPromises,
      fontLoader.ready,
    ]);

    await load();
  } catch (error) {
    console.error(error);
  } finally {
    isLoading.value = false;
    editorAutomation.ready();
  }
}

const { resolvedDefaultLyricsStyle, getResolvedMarginsForPage } =
  useScoreRendering(viewScore, zoom);

// On touch screens the lyrics pane handles text entry. A tap under a note
// selects that note without opening the system keyboard.
const selectThroughLyrics = computed(
  () => score.value.isRuleset || isTouchDevice(),
);
const pageInteraction = computed(() => ({
  isSelected,
  isAudioSelected,
  selectedLyrics: selectedLyrics.value,
  selectedHeaderFooterElement: selectedHeaderFooterElement.value,
  selectedAnnotationElement: selectedWorkspace.value.selectedAnnotationElement,
  selectedAlternateLineElement:
    selectedWorkspace.value.selectedAlternateLineElement,
  isDragSelecting: isDragSelecting.value,
  isLyricsLocked: (element: ScoreElement) =>
    (selectThroughLyrics.value && element instanceof NoteElement) ||
    (staffForElement(element)?.lyrics.locked ?? true),
}));
const pickingRangeEnd = ref(false);
watch(selectedElement, () => {
  pickingRangeEnd.value = false;
});

// Click and drag selects a run of neumes with a mouse or pen. Touch drags keep
// scrolling the score.
let selectionBeforeDrag: {
  element: ScoreElement | null;
  range: ScoreElementSelectionRange | null;
} = { element: null, range: null };
const {
  isDragging: isDragSelecting,
  marqueeStyle,
  onPointerDown: onScoreDragPointerDown,
  cancelDrag: cancelDragSelection,
} = useScoreDragSelection({
  containerRef: pageBackgroundRef,
  isDisabled: () =>
    dialogOpen.value || printMode.value || pickingRangeEnd.value,
  isRtl: () => score.value.pageSetup.melkiteRtl,
  onDragStart: () => {
    selectionBeforeDrag = {
      element: selectedElement.value,
      range: selectionRange.value,
    };
  },
  onSelectRange: (range, staffId) => {
    const elements = getStaffElements(staffId);
    activateContent(elements[range.start]);
    selectedElement.value = null;
    selectedLyrics.value = null;
    selectedHeaderFooterElement.value = null;
    selectionRange.value = { ...range };
  },
  onSelectSingle: (index, staffId) => {
    selectedElement.value = getStaffElements(staffId)[index];
  },
  onClearRange: () => {
    selectionRange.value = null;
  },
  onCancel: () => {
    if (selectionBeforeDrag.element != null) {
      selectedElement.value = selectionBeforeDrag.element;
    } else {
      selectionRange.value = selectionBeforeDrag.range;
    }
  },
});

function getStaffElements(staffId: string) {
  return staffId === ''
    ? score.value.staff.elements
    : score.value.footnotes.find((footnote) => footnote.id === staffId)!.staff
        .elements;
}

const pageHandlers: ScorePageHandlers = {
  selectElement: (element) => {
    if (phoneSelecting.value) {
      extendPhoneSelection(element);
      return;
    }
    if (
      pickingRangeEnd.value &&
      element.elementType === ElementType.Note &&
      isMainStaff.value &&
      score.value.staff.elements.includes(element)
    ) {
      pickingRangeEnd.value = false;
      setSelectionRange(element);
      return;
    }
    selectedElement.value = element;
  },
  returnToFootnoteReference: (element) => {
    selectedElement.value = element;
    pages.value[element.page - 1].isVisible = true;
    nextTick(() =>
      pageBackgroundRef.value
        ?.querySelector(`#element-${element.id}`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
    );
  },
  selectLyrics: (element) => {
    selectedLyrics.value = element;
  },
  selectHeaderFooter: (element) => {
    selectedHeaderFooterElement.value = element;
  },
  selectHeaderRichTextBox,
  selectFooterRichTextBox,
  showPropertiesPaneForRichTextNeume,
  onScoreElementContextMenu,
  setSelectionRange,
  openSyllablePositioningDialog,
  openModeKeyDialog,
  focusLyrics: focusClickedLyric,
  updateLyrics,
  updateDropCapContent,
  updateTextBox,
  blurTextBox: resumeLayoutAfterTextBlur,
  updateTextBoxHeight,
  updateRichTextBox,
  updateRichTextBoxHeight,
  updateAnnotation,
  removeAnnotation,
  setSelectedAnnotation,
  updateAlternateLine,
  setSelectedAlternateLine,
  resizeImage: (size) =>
    updateImageBox(selectedElement.value as ImageBoxElement, {
      imageWidth: size.width,
      imageHeight: size.height,
    }),
};

const {
  automation: editorAutomation,
  disposeWorkspace: disposeAutomationWorkspace,
  workspaceTextBoxMeasurement,
  workspacePageMeasurement,
  completePageMeasurement,
  failPageMeasurement,
  completeWorkspaceTextBoxMeasurement,
  failWorkspaceTextBoxMeasurement,
} = useEditorDocumentAutomation({
  enabled: !isBrowser.value,
  workspaces: () => workspaces.value as Workspace[],
  selectedWorkspace: () => selectedWorkspace.value,
  createScore: createDefaultScore,
  addWorkspace(workspace) {
    workspace.tempFileName = getTempFilename();
    addWorkspace(workspace);
  },
  removeWorkspace,
  selectWorkspace(workspace) {
    selectedWorkspace.value = workspace;
  },
  prepare: prepareWorkspaceForSerialization,
  changed(workspace) {
    if (workspace.id === selectedWorkspace.value.id) {
      save();
    } else {
      scheduleRecoverySnapshot(workspace);
    }
  },
  fonts: () => [
    ...fontCatalog.bundledFamilies(),
    ...fontCatalog.systemFamilies(),
  ],
  async saved(workspace) {
    await discardRecoverySnapshot(workspace.id);
  },
  recover: persistRecoverySnapshot,
  close: async (workspace) => {
    removeWorkspace(workspace);
    if (workspaces.value.length === 0) {
      onFileMenuNewScore();
    }
    return await discardRecoverySnapshot(workspace.id);
  },
  snapshot: createScoreRenderSnapshot,
  awaitSettledLayout,
  busyState() {
    if (isLoading.value) {
      return { reason: 'loading' };
    }

    if (closingWorkspaceIds.size > 0) {
      return {
        reason: 'workspace_closing',
        documentIds: [...closingWorkspaceIds],
      };
    }
    if (activeDialog.value) {
      return { reason: 'dialog_open', dialog: activeDialog.value };
    }
    if (recoveryDialogIsOpen.value) {
      return { reason: 'dialog_open', dialog: 'recovery' };
    }
    if (printMode.value) {
      return { reason: 'printing' };
    }
    return null;
  },
});

void initialize();

function formatDeveloperBox(box: ElementOverlayBox) {
  const lines = [
    `x=${formatDeveloperNumber(box.left)}`,
    `y=${formatDeveloperNumber(box.top)}`,
    `height=${formatDeveloperNumber(box.height)}`,
    `width=${formatDeveloperNumber(box.width)}`,
  ];

  if (box.kind != null) {
    lines.push(`type=${box.kind}`);
  }

  return lines.join('\n');
}

function formatDeveloperPageBox(element: ScoreElement, box: ElementOverlayBox) {
  return formatDeveloperBox(getDeveloperPageBox(element, box));
}

function formatDeveloperCollisionBoxes(
  element: ScoreElement,
  boxes: ElementOverlayBox[],
) {
  if (boxes.length === 0) {
    return '0';
  }

  return boxes
    .map((box, index) => {
      return `box ${index + 1}\n${formatDeveloperPageBox(element, box)}`;
    })
    .join('\n\n');
}

function getDeveloperPageBox(element: ScoreElement, box: ElementOverlayBox) {
  const elementLeft = rtl.value
    ? viewScore.value.pageSetup.pageWidth - element.x - element.width
    : element.x;

  return {
    ...box,
    left: elementLeft + box.left,
    top: element.y + box.top,
  };
}

function formatDeveloperNumber(value: number) {
  return Number.isFinite(value) ? value.toFixed(2) : String(value);
}

function getTempFilename() {
  return `Untitled-${untitledIndex++}`;
}

function getFileName(workspace: Workspace, showUnsavedChanges: boolean = true) {
  const unsavedChangesMarker =
    workspace.hasUnsavedChanges && showUnsavedChanges ? '*' : '';
  const recoveredMarker = workspace.isRecovered
    ? ` (${t(($) => $.model.recovered, { ns: 'model' })})`
    : '';

  if (workspace.filePath != null) {
    const fileName = getFileNameFromPath(workspace.filePath);
    return `${unsavedChangesMarker}${fileName}${recoveredMarker}`;
  } else {
    return `${unsavedChangesMarker}${workspace.tempFileName}${recoveredMarker}`;
  }
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  return fallback;
}

function showErrorToast(
  message: string,
  error: unknown,
  options: { id?: string | number; fallback: string },
) {
  toast.error(message, {
    id: options.id,
    description: getErrorMessage(error, options.fallback),
  });
}

function showReplyErrorToast(
  message: string,
  reply: { errorMessage?: string },
  fallback: string,
  id?: string | number,
) {
  toast.error(message, {
    id,
    description: reply.errorMessage ?? fallback,
  });
}

function showExportReplyToast(
  reply: ExportWorkspaceReplyArgs,
  successMessage: string,
  errorMessage: string,
  fallbackErrorDescription: string,
  toastId?: string | number,
) {
  if (reply.success) {
    toast.success(successMessage, {
      id: toastId,
      description: reply.filePath,
    });
    return true;
  }

  if (!reply.canceled) {
    showReplyErrorToast(errorMessage, reply, fallbackErrorDescription, toastId);
  } else if (toastId != null) {
    toast.dismiss(toastId);
  }

  return false;
}

function getHeaderForPageIndex(pageIndex: number) {
  const pageNumber = filteredPages.value[pageIndex]?.physicalPageNumber ?? 1;
  const isChapterOpening =
    runningMarkerPageMetadata.value[pageIndex]?.isChapterOpening ?? false;

  const header = score.value.getHeaderForPage(pageNumber, isChapterOpening);

  // Currently, headers only support a single text box element.
  return header.elements[0] as TextBoxElement | RichTextBoxElement;
}

function getFooterForPageIndex(pageIndex: number) {
  const pageNumber = filteredPages.value[pageIndex]?.physicalPageNumber ?? 1;
  const isChapterOpening =
    runningMarkerPageMetadata.value[pageIndex]?.isChapterOpening ?? false;

  const footer = score.value.getFooterForPage(pageNumber, isChapterOpening);

  // Currently, footers only support a single text box element.
  return footer.elements[0] as TextBoxElement | RichTextBoxElement;
}

function getHeaderFooterVariantForPageIndex(
  pageIndex: number,
): HeaderFooterVariant {
  const physicalPageNumber =
    filteredPages.value[pageIndex]?.physicalPageNumber ?? 1;
  const isChapterOpening =
    runningMarkerPageMetadata.value[pageIndex]?.isChapterOpening ?? false;
  const isOddDisplayedPage = isDisplayedPageNumberOdd(
    score.value.pageSetup,
    physicalPageNumber,
  );

  if (
    score.value.pageSetup.headerDifferentFirstPage &&
    physicalPageNumber === 1
  ) {
    return 'firstPage';
  }

  if (
    score.value.pageSetup.headerFooterDifferentChapterOpening &&
    isChapterOpening
  ) {
    return 'chapterOpening';
  }

  if (score.value.pageSetup.headerDifferentOddEven) {
    return isOddDisplayedPage ? 'odd' : 'even';
  }

  return 'default';
}

function getHeaderFooterVariantLabel(variant: HeaderFooterVariant) {
  switch (variant) {
    case 'firstPage':
      return t(($) => $.dialog.pageSetup.firstPage, { ns: 'dialog' });
    case 'chapterOpening':
      return t(($) => $.dialog.pageSetup.chapterOpening, { ns: 'dialog' });
    case 'odd':
      return t(($) => $.dialog.pageSetup.oddPages, { ns: 'dialog' });
    case 'even':
      return t(($) => $.dialog.pageSetup.evenPages, { ns: 'dialog' });
    default:
      return t(($) => $.dialog.pageSetup.defaultVariant, { ns: 'dialog' });
  }
}

function getHeaderFooterBadgeLabel(pageIndex: number, kind: HeaderFooterKind) {
  const kindLabel =
    kind === 'header'
      ? t(($) => $.dialog.pageSetup.header, { ns: 'dialog' })
      : t(($) => $.dialog.pageSetup.footer, { ns: 'dialog' });

  return `${kindLabel}: ${getHeaderFooterVariantLabel(
    getHeaderFooterVariantForPageIndex(pageIndex),
  )}`;
}

function getHeaderFooterBadgeStyle(
  pageIndex: number,
  page: Page,
  kind: HeaderFooterKind,
): StyleValue {
  const margins = getResolvedMarginsForPage(page);
  const badgeGap = 4;
  const style: CSSProperties = {
    left: withZoom(margins.left),
  };

  if (kind === 'header') {
    style.top = withZoom(
      score.value.pageSetup.headerMargin +
        getHeaderForPageIndex(pageIndex).height +
        badgeGap,
    );
  } else {
    style.bottom = withZoom(
      score.value.pageSetup.footerMargin +
        getFooterForPageIndex(pageIndex).height +
        badgeGap,
    );
  }

  return style;
}

function getTokenMetadata(pageIndex: number): TokenMetadata {
  const physicalPageNumber = filteredPages.value[pageIndex].physicalPageNumber;
  const lastPhysicalPageNumber =
    filteredPages.value[filteredPages.value.length - 1].physicalPageNumber;
  const runningMarkers = runningMarkerPageMetadata.value[pageIndex];

  return {
    pageNumber: getDisplayedPageNumber(
      score.value.pageSetup,
      physicalPageNumber,
    ),
    numberOfPages: getDisplayedPageNumber(
      score.value.pageSetup,
      lastPhysicalPageNumber,
    ),
    numerals: score.value.pageSetup.numerals,
    fileName:
      selectedWorkspace.value.filePath != null
        ? getFileNameFromPath(selectedWorkspace.value.filePath)
        : selectedWorkspace.value.tempFileName,
    filePath: currentFilePath.value || '',
    title: score.value.documentProperties.title,
    author: score.value.documentProperties.author,
    chapter: runningMarkers?.chapter ?? '',
    section: runningMarkers?.section ?? '',
  };
}

function getElementIndex(element: ScoreElement) {
  return element.index;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getLyricHtmlElement(index: number) {
  const htmlElement = getLyricsComponent(index)?.htmlElement;

  return htmlElement instanceof HTMLElement ? htmlElement : null;
}

type LyricSelectionSnapshot = {
  element: NoteElement;
  startOffset: number;
  endOffset: number;
  wasFocused: boolean;
  draft?: string;
};

function captureSelectedLyricSelection(
  preserveDraft = false,
): LyricSelectionSnapshot | null {
  const element = selectedLyrics.value;

  if (element == null) {
    return null;
  }

  const index = activeElements.value.indexOf(element);
  const htmlElement = getLyricHtmlElement(index);
  const selection = window.getSelection();

  if (htmlElement == null || selection == null || selection.rangeCount === 0) {
    return null;
  }

  const range = selection.getRangeAt(0);

  if (
    !htmlElement.contains(range.startContainer) ||
    !htmlElement.contains(range.endContainer)
  ) {
    return null;
  }

  const wasFocused = document.activeElement === htmlElement;
  return {
    element,
    startOffset: getTextOffset(
      htmlElement,
      range.startContainer,
      range.startOffset,
    ),
    endOffset: getTextOffset(htmlElement, range.endContainer, range.endOffset),
    wasFocused,
    draft: preserveDraft && wasFocused ? htmlElement.innerText : undefined,
  };
}

function getTextOffset(root: HTMLElement, container: Node, offset: number) {
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(container, offset);

  const textOffset = range.toString().length;

  return textOffset;
}

function restoreLyricSelection(lyricSelection: LyricSelectionSnapshot) {
  if (selectedLyrics.value !== lyricSelection.element) {
    return;
  }

  const index = activeElements.value.indexOf(lyricSelection.element);
  const htmlElement = getLyricHtmlElement(index);
  const selection = window.getSelection();

  if (htmlElement == null || selection == null) {
    return;
  }

  if (lyricSelection.wasFocused) {
    if (
      !document.hasFocus() ||
      (document.activeElement !== document.body &&
        document.activeElement !== htmlElement)
    ) {
      return;
    }
    if (
      lyricSelection.draft !== undefined &&
      htmlElement.innerText !== lyricSelection.draft
    ) {
      htmlElement.innerText = lyricSelection.draft;
    }
    htmlElement.focus();
  }

  const textLength = htmlElement.textContent?.length ?? 0;
  const clampedStartOffset = clamp(lyricSelection.startOffset, 0, textLength);
  const clampedEndOffset = clamp(lyricSelection.endOffset, 0, textLength);
  const range = document.createRange();

  setTextRangeBoundary(htmlElement, range, clampedStartOffset, true);
  setTextRangeBoundary(htmlElement, range, clampedEndOffset, false);

  selection.removeAllRanges();
  selection.addRange(range);
}

function setTextRangeBoundary(
  root: HTMLElement,
  range: Range,
  offset: number,
  start: boolean,
) {
  let remainingOffset = offset;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let textNode = walker.nextNode();

  while (textNode != null) {
    const textLength = textNode.textContent?.length ?? 0;

    if (remainingOffset <= textLength) {
      if (start) {
        range.setStart(textNode, remainingOffset);
      } else {
        range.setEnd(textNode, remainingOffset);
      }

      return;
    }

    remainingOffset -= textLength;
    textNode = walker.nextNode();
  }

  if (start) {
    range.setStart(root, root.childNodes.length);
  } else {
    range.setEnd(root, root.childNodes.length);
  }
}

function getFirstElementForPage(pageNumber: number) {
  const page = filteredPages.value[pageNumber - 1];

  if (!page) {
    return null;
  }

  return (
    page.lines
      .flatMap((line) => line.elements)
      .find((element) => element.elementType !== ElementType.Empty) ?? null
  );
}

function getFirstLineNumberForPage(page: Page | undefined) {
  if (!page) {
    return null;
  }

  const lineIndex = page.lines.findIndex((line) =>
    line.elements.some((element) => element.elementType !== ElementType.Empty),
  );

  return lineIndex >= 0 ? lineIndex + 1 : null;
}

function getSectionNumberForPage(pageNumber: number) {
  const anchorIndex = getSectionAnchorIndexForPage(pageNumber);

  return getSectionNumberForElementIndex(anchorIndex);
}

function getSectionAnchorIndexForPage(pageNumber: number) {
  const page = filteredPages.value[pageNumber - 1];

  if (page == null) {
    return 0;
  }

  const firstPageElement = getPageElements(page).find(
    (element) => element.elementType !== ElementType.Empty,
  );

  if (firstPageElement) {
    return firstPageElement.index;
  }

  for (let pageIndex = pageNumber - 2; pageIndex >= 0; pageIndex--) {
    const prevPage = filteredPages.value[pageIndex];

    for (
      let lineIndex = prevPage.lines.length - 1;
      lineIndex >= 0;
      lineIndex--
    ) {
      const line = prevPage.lines[lineIndex];

      for (
        let elementIndex = line.elements.length - 1;
        elementIndex >= 0;
        elementIndex--
      ) {
        const element = line.elements[elementIndex];

        if (element.elementType !== ElementType.Empty) {
          return element.index;
        }
      }
    }
  }

  return 0;
}

function getPageElements(page: Page) {
  return page.lines.flatMap((line) => line.elements);
}

function getSectionNumberForElementIndex(elementIndex: number) {
  const scoreElements = score.value.staff.elements.filter(
    (element) => element.elementType !== ElementType.Empty,
  );

  if (scoreElements.length === 0) {
    return 1;
  }

  const sectionMarkers = scoreElements.filter(isSectionMarker);
  if (sectionMarkers.length === 0) {
    return 1;
  }

  const firstScoreElementIndex = scoreElements[0].index;
  const hasDefaultSectionBeforeFirstMarker =
    sectionMarkers[0].index > firstScoreElementIndex;
  const markersAtOrBeforeElement = sectionMarkers.filter(
    (element) => element.index <= elementIndex,
  ).length;

  if (markersAtOrBeforeElement === 0) {
    return 1;
  }

  return (
    markersAtOrBeforeElement + (hasDefaultSectionBeforeFirstMarker ? 1 : 0)
  );
}

function getSectionCount() {
  const scoreElements = score.value.staff.elements.filter(
    (element) => element.elementType !== ElementType.Empty,
  );

  if (scoreElements.length === 0) {
    return 1;
  }

  const sectionMarkers = scoreElements.filter(isSectionMarker);
  if (sectionMarkers.length === 0) {
    return 1;
  }

  return (
    sectionMarkers.length +
    (sectionMarkers[0].index > scoreElements[0].index ? 1 : 0)
  );
}

function setSelectionRange(element: ScoreElement) {
  const elementIndex = activeElements.value.indexOf(element);
  if (elementIndex < 0) {
    selectedElement.value = element;
    return;
  }

  if (selectedElement.value != null) {
    const start = selectedElementIndex.value;
    if (start < 0) {
      selectedElement.value = element;
      return;
    }
    selectionRange.value = {
      start,
      end: elementIndex,
    };

    selectedElement.value = null;
  } else if (selectionRange.value != null) {
    selectionRange.value.end = elementIndex;
  }
}

function onSelectAllScoreElements() {
  const firstElementIndex = activeElements.value.findIndex(
    (element) => element.elementType !== ElementType.Empty,
  );
  const lastElementIndex = activeElements.value.findLastIndex(
    (element) => element.elementType !== ElementType.Empty,
  );

  if (firstElementIndex < 0 || lastElementIndex < 0) {
    return;
  }

  selectedElement.value = null;
  selectedLyrics.value = null;
  selectedHeaderFooterElement.value = null;
  selectionRange.value = { start: firstElementIndex, end: lastElementIndex };
}

function getNormalizedSelectionRange() {
  if (selectionRange.value == null) {
    return null;
  }

  const start = Math.min(selectionRange.value.start, selectionRange.value.end);
  const end = Math.max(selectionRange.value.start, selectionRange.value.end);

  return {
    start,
    end,
  } as ScoreElementSelectionRange;
}

const selectedRangeElements = computed(() => {
  const range = getNormalizedSelectionRange();
  return new Set(
    range === null
      ? []
      : activeElements.value.slice(range.start, range.end + 1),
  );
});

function isSelected(element: ScoreElement) {
  return (
    selectedElement.value === element ||
    selectedRangeElements.value.has(element)
  );
}

function setSelectedAnnotation(
  parent: ScoreElement | null,
  annotation: AnnotationElement,
) {
  selectedElement.value = parent;
  selectedWorkspace.value.selectedAnnotationElement = annotation;
}

function setSelectedAlternateLine(
  parent: ScoreElement | null,
  alternateLine: AlternateLineElement,
) {
  selectedElement.value = parent;
  selectedWorkspace.value.selectedAlternateLineElement = alternateLine;
}

function isAudioSelected(element: ScoreElement) {
  return audioElement.value === element;
}

function openModeKeyDialog() {
  modeKeyDialogIsOpen.value = true;
}

function openSyllablePositioningDialog() {
  syllablePositioningDialogIsOpen.value = true;
}

function openPlaybackSettingsDialog() {
  playbackSettingsDialogIsOpen.value = true;

  stopAudio();
}

function openParagraphStylesDialog(
  styleId: string = BUILT_IN_PARAGRAPH_STYLE_IDS.DefaultText,
) {
  paragraphStylesDialogSelectedStyleId.value = styleId;
  paragraphStylesDialogIsOpen.value = true;
}

const effectiveAudioOptions = computed(() => ({
  ...audioOptions,
  tuning: score.value.tuning ?? audioOptions.tuning,
}));

function updatePlaybackOptions(options: PlaybackOptions) {
  const { tuning } = score.value;
  if (tuning != null) {
    if (
      options.tuning.note !== tuning.note ||
      options.tuning.frequency !== tuning.frequency
    ) {
      commandService.value.execute(
        scoreCommandFactory.create('update-properties', {
          target: score.value,
          newValues: { tuning: options.tuning },
        }),
      );
      save();
    }
    options = { ...options, tuning: audioOptions.tuning };
  }
  Object.assign(audioOptions, options);
}

function closeExportDialog() {
  exportDialogIsOpen.value = false;
}

function setPaneVisibility(paneId: WorkspacePaneId, isVisible: boolean) {
  const visibility = paneVisibility.value;

  if (visibility[paneId] === isVisible) {
    return;
  }

  visibility[paneId] = isVisible;
}

function syncDeveloperPanelsMenuState() {
  EventBus.$emit(
    IpcRendererChannels.SetDeveloperPaneEnabled,
    editorPreferences.value.showDeveloperPanels,
  );

  EventBus.$emit(IpcRendererChannels.SetWorkspacePaneVisibility, {
    developer: paneVisibility.value.developer,
  });
}

function syncDeveloperPanelsFromPreferencesOnStartup() {
  if (editorEnvironment.value.paneLayout?.developer == null) {
    setPaneVisibility('developer', editorPreferences.value.showDeveloperPanels);
  }

  syncDeveloperPanelsMenuState();
}

function updateDeveloperToggle(
  key:
    | 'overlaysEnabled'
    | 'printOverlays'
    | 'showAdjustmentRatios'
    | 'showAnonymousBoxes'
    | 'showCollisionRegions'
    | 'showElementBoxes'
    | 'showGuides'
    | 'showGlueWidths'
    | 'showInkBoundingBoxes'
    | 'showLyricBaselines'
    | 'showLyricBoundingBoxes'
    | 'showNeumeBoundingBoxes',
  value: boolean,
) {
  editorPreferences.value[key] = value;
  saveEditorPreferences();
}

function getSelectedRichTextOwner() {
  return (
    selectedWorkspace.value.selectedAnnotationElement ??
    selectedRichTextBoxElement.value
  );
}

const selectedRichTextEditor = useActiveEditorForOwner(
  getSelectedRichTextOwner,
);

watch(
  selectedRichTextEditor,
  (editor, _, onCleanup) => {
    if (liveLayout.waitingForBlur) {
      invalidateLiveLayout();
      refineLayoutDebounced();
    }
    if (
      editor == null ||
      getSelectedRichTextOwner() !== selectedRichTextBoxElement.value
    ) {
      return;
    }
    const changed = () => {
      // Cancel the stale settlement now; the refresh starts after typing pauses.
      invalidateLiveLayout();
      refineLayoutDebounced();
    };
    editor.model.document.on('change:data', changed);
    onCleanup(() => editor.model.document.off('change:data', changed));
  },
  { flush: 'sync' },
);

function refocusSelectedRichTextEditorAfterShowingPane(
  paneId: WorkspacePaneId,
  isVisible: boolean,
) {
  if (paneId !== 'properties' || !isVisible) {
    return;
  }

  const owner = getSelectedRichTextOwner();

  if (owner == null) {
    return;
  }

  void nextTick(() => {
    if (
      paneVisibility.value.properties &&
      getSelectedRichTextOwner() === owner
    ) {
      focusLastActiveEditorForOwner(owner);
    }
  });
}

function showPropertiesPaneForRichTextNeume() {
  if (paneVisibility.value.properties) {
    return;
  }

  setPaneVisibility('properties', true);
  refocusSelectedRichTextEditorAfterShowingPane('properties', true);
}

function resetLayout() {
  const defaultVisibility = createDefaultPaneVisibility();
  const defaultEnvironment = new EditorEnvironment();

  pendingZoomFitDefaultUpdate = null;
  editorEnvironment.value.defaultZoom = defaultEnvironment.defaultZoom;
  editorEnvironment.value.defaultZoomFitMode =
    defaultEnvironment.defaultZoomFitMode;
  editorEnvironment.value.statusBarIsVisible =
    defaultEnvironment.statusBarIsVisible;
  editorEnvironment.value.paneLayout = defaultEnvironment.paneLayout;
  editorEnvironment.value.paneAccordionState = {
    ...defaultEnvironment.paneAccordionState,
  };
  zoom.value = defaultEnvironment.defaultZoom;
  zoomFitMode.value = defaultEnvironment.defaultZoomFitMode;
  statusBarIsVisible.value = defaultEnvironment.statusBarIsVisible;
  Object.assign(paneVisibility.value, defaultVisibility);
  paneVisibility.value.developer = editorPreferences.value.showDeveloperPanels;
  layoutResetCounter.value += 1;
  saveEditorEnvironment();
}

function onPaneVisibilityChange(paneId: WorkspacePaneId, isVisible: boolean) {
  if (paneId === 'developer') {
    if (!editorPreferencesHydrated.value) {
      setPaneVisibility('developer', isVisible);
      return;
    }

    setPaneVisibility('developer', isVisible);
    return;
  }

  setPaneVisibility(paneId, isVisible);
  refocusSelectedRichTextEditorAfterShowingPane(paneId, isVisible);
}

function onPaneLayoutChange(layout: EditorPaneLayout) {
  editorEnvironment.value.paneLayout = layout;
  saveEditorEnvironmentDebounced();
}

function updateEditorPreferences(form: EditorPreferences) {
  const languageChanged = editorPreferences.value.language !== form.language;
  const developerPanelsChanged =
    editorPreferences.value.showDeveloperPanels !== form.showDeveloperPanels;

  Object.assign(editorPreferences.value, form);

  if (developerPanelsChanged) {
    setPaneVisibility('developer', form.showDeveloperPanels);
    saveEditorPreferences();
    syncDeveloperPanelsMenuState();
  } else {
    saveEditorPreferences();
  }

  if (languageChanged) {
    // An empty string means "fall back to the auto-detected locale".
    i18next.changeLanguage(
      resolveLanguagePreference(form.language, navigator.language),
    );
    EventBus.$emit(IpcRendererChannels.SetLanguage, form.language);
  }
}

function saveEditorPreferences() {
  localStorage.setItem(
    'editorPreferences',
    JSON.stringify(editorPreferences.value),
  );
}

function loadEditorPreferences() {
  try {
    const savedEditorPreferences = localStorage.getItem('editorPreferences');

    if (savedEditorPreferences != null) {
      return EditorPreferences.createFrom(JSON.parse(savedEditorPreferences));
    }
  } catch (error) {
    console.error(error);
  }

  return new EditorPreferences();
}

function loadEditorEnvironment() {
  try {
    const savedEditorEnvironment = localStorage.getItem('editorEnvironment');

    if (savedEditorEnvironment != null) {
      return EditorEnvironment.createFrom(JSON.parse(savedEditorEnvironment));
    }
  } catch (error) {
    console.error(error);
  }

  return new EditorEnvironment();
}

function createInitialPaneVisibility(
  environment: EditorEnvironment,
  preferences: EditorPreferences,
) {
  const visibility = createDefaultPaneVisibility();
  const savedLayout = environment.paneLayout;

  if (savedLayout != null) {
    (Object.keys(visibility) as WorkspacePaneId[]).forEach((paneId) => {
      const paneState = savedLayout[paneId];

      if (paneState != null) {
        visibility[paneId] = paneState.visible;
      }
    });
  }

  if (!preferences.showDeveloperPanels) {
    visibility.developer = false;
  } else if (savedLayout?.developer == null) {
    visibility.developer = true;
  }

  return visibility;
}

function saveEditorEnvironment() {
  localStorage.setItem(
    'editorEnvironment',
    JSON.stringify(editorEnvironment.value),
  );
}

// Pane-layout and fit-mode zoom changes can fire rapidly (drag, resize); coalesce
// their writes.
const saveEditorEnvironmentDebounced = debounce(500, saveEditorEnvironment);

function accordionStateFor(paneId: WorkspacePaneId): string[] {
  return (
    editorEnvironment.value.paneAccordionState[paneId] ??
    DEFAULT_PANE_ACCORDION_STATE[paneId] ??
    []
  );
}

function setAccordionState(paneId: WorkspacePaneId, value: string[]) {
  editorEnvironment.value.paneAccordionState[paneId] = value;
  saveEditorEnvironment();
}

function isLastElement(element: ScoreElement) {
  return (
    activeElements.value.indexOf(element) === activeElements.value.length - 1
  );
}

function insertPelastikon() {
  document.execCommand('insertText', false, PELASTIKON);
}

function insertGorthmikon() {
  document.execCommand('insertText', false, GORTHMIKON);
}

function insertSpecialCharacter(character: string) {
  document.execCommand('insertText', false, character);
}

function addQuantitativeNeume(
  quantitativeNeume: QuantitativeNeume,
  secondaryGorgonNeume: GorgonNeume | null = null,
) {
  if (selectedElement.value == null) {
    return;
  }

  const element = new NoteElement();

  element.quantitativeNeume = quantitativeNeume;
  // Special case for neumes with secondary gorgon
  if (getSecondaryNeume(quantitativeNeume) != null) {
    element.secondaryGorgonNeume = secondaryGorgonNeume;
  }

  if (ruleAction.value === 'remove') {
    // A separator is an insertion point, even in single-note edit mode.
    addScoreElement(element, selectedElementIndex.value + 1);
    selectedElement.value = element;
    save();
    return;
  }

  // If the selected element is an alternate line element,
  // add the new element to the alternate line's elements
  // and return immediately. Alternate lines do not support
  // different entry modes.
  if (selectedWorkspace.value.selectedAlternateLineElement != null) {
    addScoreElement(
      element,
      selectedWorkspace.value.selectedAlternateLineElement.elements.length,
      selectedWorkspace.value.selectedAlternateLineElement.elements,
    );
    save();
    return;
  }

  switch (entryMode.value) {
    case EntryMode.Auto:
      if (!isLastElement(selectedElement.value) && !moveRight()) {
        return;
      }

      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, selectedElementIndex.value);
        selectedElement.value = element;
      } else {
        if (selectedElement.value.elementType === ElementType.Note) {
          if (
            (selectedElement.value as NoteElement).quantitativeNeume !==
            quantitativeNeume
          ) {
            updateNote(selectedElement.value as NoteElement, {
              quantitativeNeume,
              secondaryGorgonNeume,
            });
          } else if (
            (selectedElement.value as NoteElement).secondaryGorgonNeume !==
            secondaryGorgonNeume
          ) {
            // Special case for hyporoe gorgon
            updateNote(selectedElement.value as NoteElement, {
              secondaryGorgonNeume,
            });
          }
        } else {
          selectedElement.value = switchToSyllable(
            selectedElement.value,
            element,
          );
        }
      }
      break;
    case EntryMode.Insert:
      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, selectedElementIndex.value);
      } else {
        if (selectedElement.value.elementType === ElementType.Note) {
          const selectedElementAsNote = selectedElement.value as NoteElement;

          element.isMelisma = selectedElementAsNote.isMelisma;
          element.isHyphen = selectedElementAsNote.isHyphen;
        }

        addScoreElement(element, selectedElementIndex.value + 1);
      }
      selectedElement.value = element;
      break;

    case EntryMode.Edit:
      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, selectedElementIndex.value);
      } else if (selectedElement.value.elementType === ElementType.Note) {
        if (
          (selectedElement.value as NoteElement).quantitativeNeume !==
          quantitativeNeume
        ) {
          updateNote(selectedElement.value as NoteElement, {
            quantitativeNeume,
            secondaryGorgonNeume,
          });
        } else if (
          (selectedElement.value as NoteElement).secondaryGorgonNeume !==
          secondaryGorgonNeume
        ) {
          // Special case for hyporoe gorgon
          updateNote(selectedElement.value as NoteElement, {
            secondaryGorgonNeume,
          });
        }
      } else if (
        navigableElements.includes(selectedElement.value.elementType)
      ) {
        selectedElement.value = switchToSyllable(
          selectedElement.value,
          element,
        );
      }
      break;
  }

  save();
}

function addNeumeCombination(combo: NeumeCombination) {
  const backup: ClipboardState = {
    footnotes: clipboard.value.footnotes.slice(),
    elements: clipboard.value.elements.slice(),
    paragraphStyleIds: clipboard.value.paragraphStyleIds.slice(),
    paragraphStyles: clipboard.value.paragraphStyles.slice(),
  };
  clipboard.value = {
    footnotes: [],
    elements: combo.elements,
    paragraphStyleIds: [],
    paragraphStyles: [],
  };
  onPasteScoreElements(false);

  clipboard.value = backup;
}

function addAutoMartyria(alignRight?: boolean, note?: Note) {
  if (selectedElement.value == null) {
    return;
  }

  const element = new MartyriaElement();
  element.alignRight = alignRight === true;

  if (note != null) {
    element.note = note;
    element.auto = false;
  }

  switch (entryMode.value) {
    case EntryMode.Auto: {
      moveRight();
      const insertionIndex = selectedElementIndex.value;
      if (
        note == null &&
        !hasPrecedingPitchContext(
          activeElements.value,
          insertionIndex,
          !isMainStaff.value,
        )
      ) {
        element.auto = false;
      }

      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, insertionIndex);
        selectedElement.value = element;
      } else {
        if (selectedElement.value.elementType != ElementType.Martyria) {
          selectedElement.value = switchToMartyria(
            selectedElement.value,
            element,
          );
        }
      }
      break;
    }
    case EntryMode.Insert: {
      const insertionIndex = isLastElement(selectedElement.value)
        ? selectedElementIndex.value
        : selectedElementIndex.value + 1;
      if (
        note == null &&
        !hasPrecedingPitchContext(
          activeElements.value,
          insertionIndex,
          !isMainStaff.value,
        )
      ) {
        element.auto = false;
      }
      addScoreElement(element, insertionIndex);
      selectedElement.value = element;
      break;
    }
    case EntryMode.Edit: {
      const insertionIndex = selectedElementIndex.value;
      if (
        note == null &&
        !hasPrecedingPitchContext(
          activeElements.value,
          insertionIndex,
          !isMainStaff.value,
        )
      ) {
        element.auto = false;
      }
      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, insertionIndex);
        if (!element.auto) {
          selectedElement.value = element;
        }
      } else if (selectedElement.value.elementType != ElementType.Martyria) {
        selectedElement.value = switchToMartyria(
          selectedElement.value,
          element,
        );
      }
      break;
    }
  }

  save();
}

function addMartyriaFromPhone() {
  addAutoMartyria();
  if (
    phoneLayout.value &&
    selectedElement.value?.elementType === ElementType.Martyria &&
    !(selectedElement.value as MartyriaElement).auto
  ) {
    phoneTab.value = 'neumes';
  }
}

function addTempo(neume: TempoSign) {
  if (selectedElement.value == null) {
    return;
  }

  const element = new TempoElement();
  element.neume = neume;
  element.bpm =
    editorPreferences.value.getDefaultTempo(neume) ??
    TempoElement.getDefaultBpm(neume);

  switch (entryMode.value) {
    case EntryMode.Auto:
      moveRight();

      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, selectedElementIndex.value);
        selectedElement.value = element;
      } else {
        if (selectedElement.value.elementType === ElementType.Tempo) {
          if ((selectedElement.value as TempoElement).neume !== neume) {
            updateTempo(selectedElement.value as TempoElement, {
              neume,
            });
          }
        } else {
          selectedElement.value = switchToTempo(selectedElement.value, element);
        }
      }
      break;
    case EntryMode.Insert:
      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, selectedElementIndex.value);
      } else {
        addScoreElement(element, selectedElementIndex.value + 1);
      }
      selectedElement.value = element;
      break;
    case EntryMode.Edit:
      if (isLastElement(selectedElement.value)) {
        addScoreElement(element, selectedElementIndex.value);
      } else if (selectedElement.value.elementType === ElementType.Tempo) {
        if ((selectedElement.value as TempoElement).neume !== neume) {
          updateTempo(selectedElement.value as TempoElement, {
            neume,
          });
        }
      } else {
        selectedElement.value = switchToTempo(selectedElement.value, element);
      }
      break;
  }

  save();
}

function addDropCap(after: boolean) {
  if (selectedElement.value == null) {
    return;
  }

  const element = new DropCapElement();
  element.lineSpan = score.value.pageSetup.dropCapDefaultLineSpan;

  if (after && !isLastElement(selectedElement.value)) {
    addScoreElement(element, selectedElementIndex.value + 1);
  } else {
    addScoreElement(element, selectedElementIndex.value);
  }

  selectedElement.value = element;
  save();

  focusInsertedTextElement(element);
}

function focusInsertedTextElement(element: DropCapElement | TextBoxElement) {
  nextTick(() => {
    if (toRaw(selectedElement.value) === element) {
      getElementComponentForElement<
        InstanceType<typeof DropCap | typeof TextBox>
      >(element)?.focus();
    }
  });
}

function onClickAddImage() {
  EventBus.$emit(IpcRendererChannels.OpenImageDialog);
}

function onClickOpenScore() {
  EventBus.$emit(IpcRendererChannels.OpenScoreDialog);
}

function onClickPrintScore() {
  if (isLoading.value) {
    return;
  }

  if (
    !isBrowser.value &&
    !settleFootnoteReferences.value &&
    pages.value.some((page) => page.footnoteOverflow)
  ) {
    toast.error(t(($) => $.menu.footnotes.overflow, { ns: 'menu' }));
    return;
  }
  void onFileMenuPrint();
}

function observeSelectedHistory() {
  unsubscribeHistory?.();
  unsubscribeHistory =
    selectedWorkspace.value.commandService.subscribe(publishHistoryState);
}

function publishHistoryState(state: HistoryState) {
  const workspace = selectedWorkspace.value;
  if (
    workspace.activeFootnoteId !== null &&
    !workspace.score.footnotes.some(
      (body) => body.id === workspace.activeFootnoteId,
    )
  ) {
    workspace.activeFootnoteId = null;
    workspace.selectedElement = workspace.score.staff.elements.at(-1)!;
    workspace.selectedLyrics = null;
    workspace.selectedAnnotationElement = null;
    workspace.selectedAlternateLineElement = null;
    workspace.selectionRange = null;
  }
  canUndo.value = state.canUndo;
  canRedo.value = state.canRedo;
  EventBus.$emit(IpcRendererChannels.SetCanUndo, state.canUndo);
  EventBus.$emit(IpcRendererChannels.SetCanRedo, state.canRedo);
}

async function openFootnoteFromContextMenu(reference: ScoreElement) {
  // Reka releases its focus scope in a timer during menu unmount. Wait for
  // that unmount before queuing navigation so the menu cannot reclaim focus.
  await nextTick();
  setTimeout(() => openFootnote(reference), 0);
}

function openFootnote(
  reference: ScoreElement,
  id = elementFootnoteIds(reference)[0],
) {
  const workspace = selectedWorkspace.value;
  const footnote = workspace.score.footnotes.find((body) => body.id === id);
  if (footnote === undefined) {
    return;
  }
  const editor = selectedRichTextEditor.value;
  if (editor !== null) {
    editor.ui.getEditableElement()!.blur();
    clearActiveEditor();
  }
  const page = pages.value[reference.page - 1];
  if (page === undefined) {
    return;
  }
  page.isVisible = true;
  selectedElement.value = footnote.staff.elements.at(
    footnote.staff.elements.length > 1 ? -2 : -1,
  )!;
  if (selectedElement.value instanceof RichTextBoxElement) {
    focusSelectedRichTextBoxEditor(selectedElement.value);
  }
  nextTick(() =>
    pageBackgroundRef.value
      ?.querySelector(`#${CSS.escape(`footnote-${footnote.id}`)}`)
      ?.scrollIntoView({ block: 'nearest' }),
  );
}

function openFootnoteProperties(id: string) {
  flushPendingRichTextEditors(selectedWorkspace.value);
  showFootnoteProperties(id);
}

function insertFootnote(reference: FootnoteAnchorElement) {
  flushPendingRichTextEditors(selectedWorkspace.value);
  const plan = planFootnoteInsertion(selectedWorkspace.value, reference);
  commandService.value.executeAsBatch(plan.commands);
  save();
  openFootnote(reference);
}

function removeFootnote(reference: FootnoteAnchorElement) {
  flushPendingRichTextEditors(selectedWorkspace.value);
  selectedElement.value = reference;
  commandService.value.executeAsBatch(
    planFootnoteRemoval(score.value, reference),
  );
  save();
}

function togglePageBreak() {
  if (!isMainStaff.value) {
    return;
  }
  if (selectedElement.value && !isLastElement(selectedElement.value)) {
    commandService.value.execute(
      scoreElementCommandFactory.create('update-properties', {
        target: selectedElement.value,
        newValues: {
          pageBreak: !selectedElement.value.pageBreak,
          lineBreak: false,
          lineBreakType: null,
        },
      }),
    );

    save();
  }
}

function toggleLineBreak(lineBreakType: LineBreakType | null) {
  if (selectedElement.value && !isLastElement(selectedElement.value)) {
    // Requesting the alignment a break already has removes it; requesting the
    // other alignment switches the break rather than clearing it.
    const lineBreak = !(
      selectedElement.value.lineBreak &&
      selectedElement.value.lineBreakType === lineBreakType
    );

    commandService.value.execute(
      scoreElementCommandFactory.create('update-properties', {
        target: selectedElement.value,
        newValues: {
          lineBreak,
          pageBreak: false,
          lineBreakType: lineBreak ? lineBreakType : null,
        },
      }),
    );

    save();
  }
}

function switchToMartyria(
  element: ScoreElement,
  newElement = new MartyriaElement(),
) {
  const index = activeElements.value.indexOf(element);

  newElement.copyBreakStateFrom(element);

  replaceScoreElement(newElement, index);

  return newElement;
}

function switchToTempo(oldElement: ScoreElement, newElement: TempoElement) {
  const index = activeElements.value.indexOf(oldElement);

  newElement.copyBreakStateFrom(oldElement);

  replaceScoreElement(newElement, index);

  return newElement;
}

function switchToSyllable(oldElement: ScoreElement, newElement: NoteElement) {
  const index = activeElements.value.indexOf(oldElement);

  newElement.copyBreakStateFrom(oldElement);

  replaceScoreElement(newElement, index);

  return newElement;
}

async function focusSelectedNoteLyrics(note: NoteElement) {
  const workspace = selectedWorkspace.value;
  const initialFocus = document.activeElement;
  const isCurrent = () =>
    workspace === selectedWorkspace.value &&
    selectedElement.value === note &&
    activeElements.value.includes(note) &&
    document.activeElement === initialFocus &&
    document.hasFocus();

  let component = getLyricsComponentForElement(note);
  if (component === undefined) {
    await nextTick();
    if (!isCurrent()) {
      return;
    }

    const page = pages.value[note.page - 1];
    if (page !== undefined && !page.isVisible) {
      page.isVisible = true;
      await nextTick();
    }
    component = getLyricsComponentForElement(note);
  }

  if (!isCurrent() || component === undefined) {
    return;
  }
  const { htmlElement } = component;
  if (!htmlElement.isContentEditable) {
    return;
  }
  component.focus(true);
  // Select the syllable again after the focus event updates the selection.
  await nextTick();
  if (
    workspace === selectedWorkspace.value &&
    selectedLyrics.value === note &&
    document.activeElement === htmlElement
  ) {
    component.focus(true);
  }
}

function focusClickedLyric(element: NoteElement) {
  if (selectThroughLyrics.value) {
    pageHandlers.selectElement(element);
    return;
  }
  activateContent(element);
  getLyricsComponentForElement(element)?.focus(false);
}

function selectHeaderRichTextBox(pageIndex: number) {
  const element = getHeaderForPageIndex(pageIndex);

  if (isRichTextBoxElement(element)) {
    selectHeaderFooterRichTextBox(element, pageIndex, 'header');
  }
}

function selectFooterRichTextBox(pageIndex: number) {
  const element = getFooterForPageIndex(pageIndex);

  if (isRichTextBoxElement(element)) {
    selectHeaderFooterRichTextBox(element, pageIndex, 'footer');
  }
}

function selectHeaderFooterRichTextBox(
  element: RichTextBoxElement,
  pageIndex: number,
  region: 'header' | 'footer',
) {
  const alreadySelected = selectedRichTextBoxElement.value === element;

  preferredRichTextBoxFocusTarget.value = { element, pageIndex, region };
  selectedHeaderFooterElement.value = element;

  if (alreadySelected) {
    focusSelectedRichTextBoxEditor(element);
  }
}

function focusSelectedRichTextBoxEditor(element: RichTextBoxElement) {
  nextTick(() => {
    if (
      selectedRichTextBoxElement.value !== element ||
      isActiveEditorForOwner(element)
    ) {
      return;
    }

    const component = getRichTextBoxComponentRef(element);

    clearPreferredRichTextBoxFocusTarget(element);
    component?.focus();
  });
}

function getRichTextBoxComponentRef(element: RichTextBoxElement) {
  return (
    getPreferredRichTextBoxComponentRef(element) ??
    getRichTextBoxComponentRefs(element)[0]
  );
}

function getRichTextBoxComponentRefs(element: RichTextBoxElement) {
  return getTextBoxComponentRefs<RichTextBoxComponent>(element);
}

function getTextBoxComponentRefs<T>(
  element: TextBoxElement | RichTextBoxElement,
) {
  const components: T[] = [];
  const component = getElementComponentForElement<T>(element);
  if (component != null) {
    components.push(component);
  }

  for (let pageIndex = 0; pageIndex < filteredPages.value.length; pageIndex++) {
    const pageContent = getPageContent(pageIndex);
    if (pageContent == null) {
      continue;
    }
    if (
      score.value.pageSetup.showHeader &&
      getHeaderForPageIndex(pageIndex) === element
    ) {
      const component = pageContent.getHeaderFooterRef<T>('header');
      if (component != null) {
        components.push(component);
      }
    }
    if (
      score.value.pageSetup.showFooter &&
      getFooterForPageIndex(pageIndex) === element
    ) {
      const component = pageContent.getHeaderFooterRef<T>('footer');
      if (component != null) {
        components.push(component);
      }
    }
  }
  return components;
}

function getPreferredRichTextBoxComponentRef(element: RichTextBoxElement) {
  const target = preferredRichTextBoxFocusTarget.value;

  if (target == null || target.element !== element) {
    return undefined;
  }

  return getPageContent(
    target.pageIndex,
  )?.getHeaderFooterRef<RichTextBoxComponent>(target.region);
}

function clearPreferredRichTextBoxFocusTarget(element?: RichTextBoxElement) {
  const target = preferredRichTextBoxFocusTarget.value;

  if (target == null || element == null || target.element === element) {
    preferredRichTextBoxFocusTarget.value = null;
  }
}

function getAnnotationComponentRef(annotation: AnnotationElement) {
  return getAnnotationContext(annotation)?.component;
}

function getAnnotationContext(annotation: AnnotationElement) {
  for (const element of allElements.value) {
    if (!isSyllableElement(element)) {
      continue;
    }

    const annotationIndex = element.annotations.indexOf(annotation);

    if (annotationIndex >= 0) {
      const component = scorePageContents.value
        ?.map((page) => page.getAnnotationRef(element, annotationIndex))
        .find((component) => component != null);

      return { component, parent: element };
    }
  }

  return undefined;
}

function isTextInputFocused() {
  return (
    document.activeElement instanceof HTMLInputElement ||
    document.activeElement instanceof HTMLTextAreaElement ||
    (document.activeElement instanceof HTMLElement &&
      document.activeElement.isContentEditable)
  );
}

const toolbarInteractionKeyCodes = new Set([
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'End',
  'Enter',
  'Home',
  'Space',
  'Tab',
]);

type WorkspaceTabNavigationDirection = 'previous' | 'next';

function isEditorShortcutIgnored(event: KeyboardEvent) {
  // The home page covers the editor.
  if (libraryHome.visible.value) {
    return true;
  }
  return (
    event.target instanceof Element &&
    (event.target.closest('[data-editor-shortcuts="ignore"]') != null ||
      (toolbarInteractionKeyCodes.has(event.code) &&
        event.target.closest('[role="toolbar"], [data-slot="toolbar"]') !=
          null))
  );
}

function onEditorViewportResize() {
  if (zoomFitMode.value != null) {
    performZoomToFit();
  }
}

function onScroll() {
  calculatePageNumber();
}

type ZoomWheelAnchor =
  | {
      kind: 'page';
      pageElement: HTMLElement;
      clientX: number;
      clientY: number;
      pageX: number;
      pageY: number;
    }
  | {
      kind: 'scroll';
      scrollX: number;
      scrollY: number;
      viewportOffsetX: number;
      viewportOffsetY: number;
    };

function resetZoomWheelDelta() {
  zoomWheelDelta = 0;
  clearZoomWheelDeltaReset();
}

function clearZoomWheelDeltaReset() {
  if (zoomWheelResetTimeout == null) {
    return;
  }

  window.clearTimeout(zoomWheelResetTimeout);
  zoomWheelResetTimeout = null;
}

function scheduleZoomWheelDeltaReset() {
  clearZoomWheelDeltaReset();

  zoomWheelResetTimeout = window.setTimeout(() => {
    zoomWheelDelta = 0;
    zoomWheelResetTimeout = null;
  }, ZOOM_WHEEL_DELTA_RESET_DELAY_MS);
}

function createZoomWheelAnchor(
  event: Pick<MouseEvent, 'target' | 'clientX' | 'clientY'>,
  pageBackgroundElement: HTMLElement,
  zoomValue: number,
): ZoomWheelAnchor {
  const pageElement =
    event.target instanceof Element ? event.target.closest('.page') : null;

  if (
    pageElement instanceof HTMLElement &&
    pageBackgroundElement.contains(pageElement)
  ) {
    const pageRect = pageElement.getBoundingClientRect();

    return {
      kind: 'page',
      pageElement,
      clientX: event.clientX,
      clientY: event.clientY,
      pageX: (event.clientX - pageRect.left) / zoomValue,
      pageY: (event.clientY - pageRect.top) / zoomValue,
    };
  }

  // Fallback for gutters/padding between pages. Fixed page margins and
  // container padding do not scale, so this only approximately preserves the
  // cursor position when the wheel event is not over a page.
  const backgroundRect = pageBackgroundElement.getBoundingClientRect();
  const computedStyle = getComputedStyle(pageBackgroundElement);
  const viewportOffsetX =
    event.clientX - backgroundRect.left - parseFloat(computedStyle.paddingLeft);
  const viewportOffsetY =
    event.clientY - backgroundRect.top - parseFloat(computedStyle.paddingTop);

  return {
    kind: 'scroll',
    scrollX: pageBackgroundElement.scrollLeft + viewportOffsetX,
    scrollY: pageBackgroundElement.scrollTop + viewportOffsetY,
    viewportOffsetX,
    viewportOffsetY,
  };
}

function restoreZoomWheelAnchor(
  anchor: ZoomWheelAnchor,
  pageBackgroundElement: HTMLElement,
  previousZoom: number,
) {
  nextTick(() => {
    if (!pageBackgroundElement.isConnected) {
      return;
    }

    if (anchor.kind === 'page') {
      if (!pageBackgroundElement.contains(anchor.pageElement)) {
        return;
      }

      const pageRect = anchor.pageElement.getBoundingClientRect();
      pageBackgroundElement.scrollLeft +=
        pageRect.left + anchor.pageX * zoom.value - anchor.clientX;
      pageBackgroundElement.scrollTop +=
        pageRect.top + anchor.pageY * zoom.value - anchor.clientY;
    } else {
      const zoomRatio = zoom.value / previousZoom;

      if (!Number.isFinite(zoomRatio) || zoomRatio <= 0) {
        return;
      }

      pageBackgroundElement.scrollLeft =
        anchor.scrollX * zoomRatio - anchor.viewportOffsetX;
      pageBackgroundElement.scrollTop =
        anchor.scrollY * zoomRatio - anchor.viewportOffsetY;
    }

    calculatePageNumber();
  });
}

function applyZoomWheelStep(
  event: WheelEvent,
  pageBackgroundElement: HTMLElement,
  direction: 1 | -1,
) {
  const previousZoom = zoom.value;
  const anchor = createZoomWheelAnchor(
    event,
    pageBackgroundElement,
    previousZoom,
  );

  if (zoomToNearestStep(direction)) {
    restoreZoomWheelAnchor(anchor, pageBackgroundElement, previousZoom);
  }
}

// Two-finger pinch on a touch screen zooms the score around the point
// between the fingers. The browser's own page zoom is turned off in app.css.
let pinch: { distance: number; zoom: number } | null = null;
let pinchFrame = 0;

function touchDistance(touches: TouchList) {
  return Math.hypot(
    touches[0].clientX - touches[1].clientX,
    touches[0].clientY - touches[1].clientY,
  );
}

function onPageBackgroundTouchStart(event: TouchEvent) {
  if (event.touches.length === 2) {
    pinch = { distance: touchDistance(event.touches), zoom: zoom.value };
  }
}

function onPageBackgroundTouchMove(event: TouchEvent) {
  if (pinch == null || event.touches.length !== 2 || dialogOpen.value) {
    return;
  }
  event.preventDefault();

  const element = event.currentTarget as HTMLElement;
  const clientX = (event.touches[0].clientX + event.touches[1].clientX) / 2;
  const clientY = (event.touches[0].clientY + event.touches[1].clientY) / 2;
  const target = document.elementFromPoint(clientX, clientY);
  const newZoom = Math.min(
    MAX_ZOOM,
    Math.max(
      MIN_ZOOM,
      Math.round(
        ((pinch.zoom * touchDistance(event.touches)) / pinch.distance) * 100,
      ) / 100,
    ),
  );

  cancelAnimationFrame(pinchFrame);
  pinchFrame = requestAnimationFrame(() => {
    const previousZoom = zoom.value;
    if (newZoom === previousZoom) {
      return;
    }
    const anchor = createZoomWheelAnchor(
      { target, clientX, clientY },
      element,
      previousZoom,
    );
    updateZoom(newZoom);
    restoreZoomWheelAnchor(anchor, element, previousZoom);
  });
}

function onPageBackgroundTouchEnd(event: TouchEvent) {
  if (pinch !== null && event.touches.length < 2) {
    pinch = null;
    // The last pinch frame may still be waiting to change the zoom.
    requestAnimationFrame(commitReflowZoom);
  }
}

function onPageBackgroundWheel(event: WheelEvent) {
  const isZoomWheelShortcut =
    event.ctrlKey || (platformService.isMac && event.metaKey);

  if (event.defaultPrevented || !isZoomWheelShortcut) {
    return;
  }

  const pageBackgroundElement =
    event.currentTarget instanceof HTMLElement
      ? event.currentTarget
      : pageBackgroundRef.value;

  if (pageBackgroundElement == null) {
    return;
  }

  const { deltaY } = event;

  if (deltaY === 0) {
    return;
  }

  // This is a vertical Ctrl/Cmd+wheel over the document: suppress the browser's
  // native zoom even if we decline to zoom below (e.g. while a dialog is open).
  event.preventDefault();

  if (dialogOpen.value) {
    return;
  }

  // Discrete wheels (e.g. Firefox in line/page mode) deliver one notch per
  // event, so zoom a single step immediately. The accumulator below is tuned
  // for high-resolution pixel deltas (mice and trackpad pinch in Chromium);
  // accumulating discrete notches would require several to cross the
  // threshold, making one deliberate notch feel unresponsive.
  if (event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL) {
    resetZoomWheelDelta();
    applyZoomWheelStep(event, pageBackgroundElement, deltaY < 0 ? 1 : -1);
    return;
  }

  if (zoomWheelDelta !== 0 && Math.sign(zoomWheelDelta) !== Math.sign(deltaY)) {
    zoomWheelDelta = 0;
  }

  zoomWheelDelta += deltaY;

  if (Math.abs(zoomWheelDelta) < ZOOM_WHEEL_DELTA_THRESHOLD) {
    scheduleZoomWheelDeltaReset();
    return;
  }

  const direction = zoomWheelDelta < 0 ? 1 : -1;

  resetZoomWheelDelta();
  applyZoomWheelStep(event, pageBackgroundElement, direction);
}

function insertSheetText(text = '') {
  const current = selectedElement.value;
  if (!current || selectedElementIndex.value < 0) {
    return;
  }
  const index = selectedElementIndex.value + (isLastElement(current) ? 0 : 1);
  const element = inlineText(text);
  addScoreElement(element, index);
  selectedElement.value = element;
  save();
  nextTick(() => {
    if (toRaw(selectedElement.value) === element) {
      getElementComponentForElement<InstanceType<typeof TextBox>>(
        element,
      )?.focus(true);
    }
  });
}

function handleSheetKey(event: KeyboardEvent) {
  if (
    !isMainStaff.value ||
    selectedElementIndex.value < 0 ||
    selectedWorkspace.value.selectedAnnotationElement ||
    selectedWorkspace.value.selectedAlternateLineElement ||
    event.metaKey ||
    ((event.ctrlKey || event.altKey) && !event.getModifierState('AltGraph')) ||
    (event.target instanceof Element &&
      event.target.closest('select, [role="menu"], [role="listbox"]'))
  ) {
    return false;
  }

  // A held key must not continue deleting adjacent notes after the separator.
  if (
    score.value.isRuleset &&
    event.repeat &&
    (event.key === 'Delete' ||
      event.key === 'Backspace' ||
      event.key === '=' ||
      event.key === 'Enter')
  ) {
    event.preventDefault();
    return true;
  }
  const action = sheetKeyAction(event.key, ruleAction.value);
  if (!action) {
    return false;
  }
  event.preventDefault();
  switch (action) {
    case 'ignore':
      break;
    case 'remove':
      deleteSelectedElement();
      break;
    case 'equals':
      insertRuleSeparator();
      break;
    case 'next':
      endRule();
      break;
    case 'text':
      insertSheetText(event.key === 'Dead' ? '' : event.key);
      break;
  }
  return true;
}

function onKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || printMode.value) {
    return;
  }

  if (dialogOpen.value) {
    if (handleDialogEditShortcut(event)) {
      event.preventDefault();
    }

    return;
  }

  if (
    event.code === 'Escape' &&
    selectedWorkspace.value.activeFootnoteId !== null &&
    selectedElement.value instanceof RichTextBoxElement &&
    isTextInputFocused()
  ) {
    flushPendingRichTextEditors(selectedWorkspace.value);
    blurActiveElement();
    event.preventDefault();
    return;
  }

  if (phoneSinging.value) {
    return;
  }

  const editorShortcutIgnored = isEditorShortcutIgnored(event);

  if (platformService.isMac && isTextInputFocused()) {
    onKeydownMac(event);
  }

  if (event.defaultPrevented || editorShortcutIgnored) {
    return;
  }

  if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey) {
    if (
      event.code === 'KeyE' ||
      event.code === 'KeyS' ||
      event.code === 'KeyL'
    ) {
      event.preventDefault();
      if (event.repeat) {
        return;
      }
      if (event.code === 'KeyL') {
        practiceLoop.value = !practiceLoop.value;
      } else if (event.code === 'KeyE') {
        playExercise();
      } else {
        playSelection();
      }
      return;
    }
  }

  // Handle undo / redo
  // See https://github.com/electron/electron/issues/3682.
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.getModifierState('AltGraph') &&
    !isTextInputFocused()
  ) {
    if (event.code === 'KeyZ') {
      if (platformService.isMac && event.shiftKey) {
        throttled.onFileMenuRedo();
      } else {
        throttled.onFileMenuUndo();
      }
      event.preventDefault();
      return;
    } else if (event.code === 'KeyY') {
      if (!platformService.isMac) {
        throttled.onFileMenuRedo();
        event.preventDefault();
        return;
      }
    } else if (event.code === 'KeyX') {
      throttled.onCutScoreElements();
      event.preventDefault();
      return;
    } else if (event.code === 'KeyC') {
      if (event.shiftKey) {
        throttled.onFileMenuCopyAsHtml();
      } else {
        throttled.onCopyScoreElements();
      }
      event.preventDefault();
      return;
    } else if (event.code === 'KeyV') {
      const includeLyrics = event.shiftKey;
      throttled.onPasteScoreElements(includeLyrics);
      event.preventDefault();
      return;
    } else if (event.code === 'KeyA' && !event.shiftKey) {
      throttled.onSelectAllScoreElements();
      event.preventDefault();
      return;
    } else if (event.code === 'KeyI' && !event.shiftKey) {
      switch (entryMode.value) {
        case EntryMode.Auto:
          updateEntryMode(EntryMode.Insert);
          break;
        case EntryMode.Insert:
          updateEntryMode(EntryMode.Edit);
          break;
        case EntryMode.Edit:
          updateEntryMode(EntryMode.Auto);
          break;
      }
      return;
    } else if (event.code === 'KeyU' && !event.shiftKey) {
      switch (entryMode.value) {
        case EntryMode.Auto:
          updateEntryMode(EntryMode.Edit);
          break;
        case EntryMode.Edit:
          updateEntryMode(EntryMode.Insert);
          break;
        case EntryMode.Insert:
          updateEntryMode(EntryMode.Auto);
          break;
      }
      return;
    }
  }

  if (selectedLyrics.value != null) {
    return onKeydownLyrics(event);
  }

  if (
    !isTextInputFocused() &&
    (isBrowser.value || score.value.isRuleset) &&
    handleSheetKey(event)
  ) {
    return;
  }

  if (selectedElement.value?.elementType === ElementType.DropCap) {
    return onKeydownDropCap(event);
  }

  if (
    selectedElement.value?.elementType === ElementType.TextBox &&
    ruleAction.value !== 'remove'
  ) {
    return onKeydownTextBox(event);
  }

  if (!isTextInputFocused()) {
    return onKeydownNeume(event);
  }
}

function onKeydownNeume(event: KeyboardEvent) {
  let handled = false;

  if (event.shiftKey) {
    switch (event.code) {
      case 'ArrowLeft':
        throttled.moveSelectionLeft();
        handled = true;
        break;
      case 'ArrowRight':
        throttled.moveSelectionRight();
        handled = true;
        break;
    }
  } else {
    switch (event.code) {
      case 'End':
        if (selectedWorkspace.value.activeFootnoteId !== null) {
          selectedElement.value = activeElements.value.at(-1)!;
          handled = true;
        }
        break;
      case 'ArrowLeft':
        if (!rtl.value) {
          throttled.moveLeft();
        } else {
          throttled.moveRight();
        }
        handled = true;
        break;
      case 'ArrowRight':
        if (!rtl.value) {
          throttled.moveRight();
        } else {
          throttled.moveLeft();
        }
        handled = true;
        break;
      case 'ArrowDown': {
        const element = selectedElement.value;
        if (
          (event.ctrlKey || event.metaKey) &&
          element != null &&
          isSyllableElement(element)
        ) {
          void focusSelectedNoteLyrics(element);
          handled = true;
        }
        break;
      }
      case 'Space':
        if (!event.repeat) {
          if (audioService.state === AudioState.Stopped || event.ctrlKey) {
            playAudio();
          } else {
            pauseAudio();
          }
          handled = true;
        }
        break;
      case 'Backspace':
        handled = true;
        throttled.deletePreviousElement();
        break;
      case 'Delete':
        handled = true;
        throttled.deleteSelectedElement();
        break;
    }
  }

  if (
    !isBrowser.value &&
    !score.value.isRuleset &&
    selectedElement.value != null &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  ) {
    if (neumeKeyboard.isModifier(event.code)) {
      keyboardModifier.value = event.code;
      handled = true;
    }

    const quantitativeMapping = neumeKeyboard.findQuantitativeMapping(
      event,
      keyboardModifier.value,
    );

    if (quantitativeMapping != null) {
      handled = true;

      if (quantitativeMapping.acceptsLyricsOption != null) {
        if (selectedElement.value.elementType === ElementType.Note) {
          throttled.updateNoteAndSave(selectedElement.value as NoteElement, {
            acceptsLyrics: quantitativeMapping.acceptsLyricsOption,
          });
        }
      } else {
        throttled.addQuantitativeNeume(
          quantitativeMapping.neume as QuantitativeNeume,
        );
      }
    }

    const tempoMapping = neumeKeyboard.findTempoMapping(
      event,
      keyboardModifier.value,
    );

    if (tempoMapping != null) {
      handled = true;
      throttled.addTempo(tempoMapping.neume as TempoSign);
    }

    if (
      keyboardModifier.value == null &&
      neumeKeyboard.isMartyria(event.code)
    ) {
      handled = true;
      throttled.addAutoMartyria(event.shiftKey);
    }

    const martyriaConfigMapping = neumeKeyboard.findMartyriaConfigMapping(
      event,
      keyboardModifier.value,
    );

    if (martyriaConfigMapping != null) {
      if (martyriaConfigMapping.note != null) {
        handled = true;

        throttled.addAutoMartyria(
          martyriaConfigMapping.martyriaAlignmentToggle,
          martyriaConfigMapping.note,
        );
      }
    }

    if (
      selectedElement.value.elementType === ElementType.Note &&
      !event.repeat
    ) {
      const noteElement = selectedElement.value as NoteElement;

      const gorgonMapping = neumeKeyboard.findGorgonMapping(
        event,
        keyboardModifier.value,
      );

      if (gorgonMapping != null) {
        handled = true;
        const gorgonNeumes = gorgonMapping.neumes as GorgonNeume[];
        const secondaryGorgonNeume = getSecondaryGorgonNeume(gorgonNeumes);

        if (
          toolbarInnerNeume.value === 'Secondary' &&
          noteElement.quantitativeNeume !== QuantitativeNeume.Hyporoe &&
          getSecondaryNeume(noteElement.quantitativeNeume) != null &&
          secondaryGorgonNeume != null
        ) {
          throttled.setSecondaryGorgon(noteElement, secondaryGorgonNeume);
        } else {
          throttled.setGorgon(noteElement, gorgonNeumes);
        }
      }

      const vocalExpressionMapping = neumeKeyboard.findVocalExpressionMapping(
        event,
        keyboardModifier.value,
      );

      if (vocalExpressionMapping != null) {
        handled = true;

        if (vocalExpressionMapping.neume === VocalExpressionNeume.Vareia) {
          throttled.updateNoteAndSave(noteElement, {
            vareia: !noteElement.vareia,
          });
        } else {
          throttled.setVocalExpression(
            noteElement,
            vocalExpressionMapping.neume as VocalExpressionNeume,
          );
        }
      }

      const tieMapping = neumeKeyboard.findTieMapping(
        event,
        keyboardModifier.value,
      );

      if (tieMapping != null) {
        handled = true;

        throttled.setTie(noteElement, tieMapping.neumes as Tie[]);
      }

      const fthoraMapping = neumeKeyboard.findFthoraMapping(
        event,
        keyboardModifier.value,
      );

      if (fthoraMapping != null) {
        handled = true;
        throttled.setFthoraNote(noteElement, fthoraMapping.neumes as Fthora[]);
      }

      const accidentalMapping = neumeKeyboard.findAccidentalMapping(
        event,
        keyboardModifier.value,
      );

      if (accidentalMapping != null) {
        handled = true;
        throttled.setAccidental(
          noteElement,
          accidentalMapping.neume as Accidental,
        );
      }

      const hapliMapping = neumeKeyboard.findHapliMapping(
        event,
        keyboardModifier.value,
      );

      if (hapliMapping != null) {
        handled = true;

        if (hapliMapping.neume === TimeNeume.Koronis) {
          throttled.updateNoteAndSave(noteElement, {
            koronis: !noteElement.koronis,
          });
        } else {
          throttled.setTimeNeume(noteElement, hapliMapping.neume as TimeNeume);
        }
      }

      const measureNumberMapping = neumeKeyboard.findMeasureNumberMapping(
        event,
        keyboardModifier.value,
      );

      if (measureNumberMapping != null) {
        handled = true;
        throttled.setMeasureNumber(
          noteElement,
          measureNumberMapping.neume as MeasureNumber,
        );
      }

      const measureBarMapping = neumeKeyboard.findMeasureBarMapping(
        event,
        keyboardModifier.value,
      );

      if (measureBarMapping != null) {
        handled = true;
        throttled.setMeasureBarNote(
          noteElement,
          measureBarMapping.neume as MeasureBar,
        );
      }

      const isonMapping = neumeKeyboard.findIsonMapping(
        event,
        keyboardModifier.value,
      );

      if (isonMapping != null) {
        handled = true;
        throttled.setIson(noteElement, isonMapping.neume as Ison);
      }

      if (
        keyboardModifier.value == null &&
        neumeKeyboard.isMartyria(event.code)
      ) {
        throttled.addAutoMartyria();
      } else if (
        keyboardModifier.value == null &&
        neumeKeyboard.isKlasma(event.code)
      ) {
        throttled.setKlasma(noteElement);
      } else if (
        keyboardModifier.value == null &&
        neumeKeyboard.isNoteIndicator(event.code)
      ) {
        throttled.updateNoteAndSave(noteElement, {
          noteIndicator: !noteElement.noteIndicator,
        });
      }
    } else if (
      selectedElement.value.elementType === ElementType.Martyria &&
      !event.repeat
    ) {
      const martyriaElement = selectedElement.value as MartyriaElement;

      const fthoraMapping = neumeKeyboard.findFthoraMapping(
        event,
        keyboardModifier.value,
      );

      if (fthoraMapping != null) {
        handled = true;
        throttled.setFthoraMartyria(
          martyriaElement,
          fthoraMapping.neumes as Fthora[],
        );
      }

      const tempoMapping = neumeKeyboard.findMartyriaTempoMapping(
        event,
        keyboardModifier.value,
      );

      if (tempoMapping != null) {
        handled = true;
        throttled.setMartyriaTempo(
          martyriaElement,
          tempoMapping.neume as TempoSign,
        );
      }

      const measureBarMapping = neumeKeyboard.findMeasureBarMapping(
        event,
        keyboardModifier.value,
      );

      if (measureBarMapping != null) {
        handled = true;
        throttled.setMeasureBarMartyria(
          martyriaElement,
          measureBarMapping.neume as MeasureBar,
        );
      }

      const martyriaConfigMapping = neumeKeyboard.findMartyriaConfigMapping(
        event,
        keyboardModifier.value,
      );

      if (martyriaConfigMapping != null) {
        handled = true;

        if (martyriaConfigMapping.note != null) {
          // This case will not currently happen
          // because no keyboard mapping exist for it
          throttled.updateMartyria(martyriaElement, {
            note: martyriaConfigMapping.note,
            auto: false,
          });
        } else if (martyriaConfigMapping.scale != null) {
          if (martyriaElement.scale !== martyriaConfigMapping.scale) {
            throttled.updateMartyria(martyriaElement, {
              scale: martyriaConfigMapping.scale,
              auto: false,
            });
          }
        } else if (martyriaConfigMapping.martyriaAlignmentToggle === true) {
          throttled.updateMartyria(martyriaElement, {
            alignRight: !martyriaElement.alignRight,
          });
        } else if (martyriaConfigMapping.martyriaAutoToggle === true) {
          throttled.updateMartyria(martyriaElement, {
            auto: !martyriaElement.auto,
          });
        }
      }
    }
  }
  if (handled) {
    event.preventDefault();
  }
}

function onKeydownLyrics(event: KeyboardEvent) {
  let handled = false;

  // Do not allow enter key in lyrics
  if (event.code === 'Enter') {
    event.preventDefault();
    return;
  }

  switch (event.code) {
    case 'ArrowRight':
      if (event.shiftKey) {
        return;
      }

      if (event.ctrlKey || event.metaKey) {
        if (!rtl.value) {
          throttled.moveToNextLyricBox();
        } else {
          throttled.moveToPreviousLyricBox();
        }
        handled = true;
      } else if (
        !rtl.value &&
        getCursorPosition() === getLyricLength(selectedLyrics.value!)
      ) {
        throttled.moveToNextLyricBox();
        handled = true;
      } else if (rtl.value && getCursorPosition() === 0) {
        throttled.moveToPreviousLyricBox();
        handled = true;
      }
      break;
    case 'ArrowLeft':
      if (event.shiftKey) {
        return;
      }

      if (event.ctrlKey || event.metaKey) {
        if (!rtl.value) {
          throttled.moveToPreviousLyricBox();
        } else {
          throttled.moveToNextLyricBox();
        }
        handled = true;
      } else if (!rtl.value && getCursorPosition() === 0) {
        throttled.moveToPreviousLyricBox();
        handled = true;
      } else if (
        rtl.value &&
        getCursorPosition() === getLyricLength(selectedLyrics.value!)
      ) {
        throttled.moveToNextLyricBox();
        handled = true;
      }
      break;
    case 'ArrowUp':
      if (event.shiftKey) {
        return;
      }

      if (event.ctrlKey || event.metaKey) {
        selectedElement.value = selectedLyrics.value;
        blurActiveElement();
        window.getSelection()?.removeAllRanges();
        handled = true;
      }
      break;
    case 'Space':
      // Ctrl + Space should add a normal space character
      if (event.ctrlKey || event.metaKey) {
        document.execCommand('insertText', false, ' ');
      } else {
        throttled.moveToNextLyricBox(true);
      }
      handled = true;
      break;
    case 'Minus': {
      if (event.shiftKey) {
        document.execCommand('insertText', false, '_');
      } else {
        document.execCommand('insertText', false, '-');
      }

      // Ctrl key overrides the "go to next lyrics" (Alt key for mac)
      const overridden =
        (platformService.isMac && event.altKey) ||
        (!platformService.isMac && event.ctrlKey);

      if (
        !overridden &&
        getCursorPosition() === getLyricLength(selectedLyrics.value!)
      ) {
        if (getNextLyricBoxIndex() >= 0) {
          throttled.moveToNextLyricBox();
        } else {
          // If this is the last lyric box, blur
          // so that the melisma is registered and
          // the user doesn't accidentally type more
          // characters into box
          const index = activeElements.value.indexOf(selectedLyrics.value!);
          getLyricsComponent(index)!.blur();
        }
      }

      handled = true;
      break;
    }
    case 'KeyJ': {
      if (!rtl.value) {
        return;
      }
      if (event.shiftKey) {
        document.execCommand('insertText', false, TATWEEL);
      } else {
        return;
      }

      // Ctrl key overrides the "go to next lyrics" (Alt key for mac)
      const overridden =
        (platformService.isMac && event.altKey) ||
        (!platformService.isMac && event.ctrlKey);

      if (
        !overridden &&
        getCursorPosition() === getLyricLength(selectedLyrics.value!)
      ) {
        if (getNextLyricBoxIndex() >= 0) {
          throttled.moveToNextLyricBox();
        } else {
          // If this is the last lyric box, blur
          // so that the melisma is registered and
          // the user doesn't accidentally type more
          // characters into box
          const index = activeElements.value.indexOf(selectedLyrics.value!);
          getLyricsComponent(index)!.blur();
        }
      }

      handled = true;
      break;
    }
  }

  if (handled) {
    event.preventDefault();
  }
}

function onKeydownDropCap(event: KeyboardEvent) {
  const index = activeElements.value.indexOf(selectedElement.value!);
  const htmlElement = getElementComponent<InstanceType<typeof DropCap>>(index);
  if (htmlElement === undefined) {
    return;
  }

  let handled = false;
  switch (event.code) {
    case 'Enter':
      // Do not allow enter key in drop caps
      handled = true;
      break;
    case 'Tab':
      throttled.moveRight();
      handled = true;
      break;
    case 'ArrowLeft':
      if (!rtl.value && getCursorPosition() === 0) {
        throttled.moveLeft();
        handled = true;
      } else if (
        rtl.value &&
        getCursorPosition() === htmlElement.textElement.getInnerText().length
      ) {
        throttled.moveRight();
        handled = true;
      }
      break;
    case 'ArrowRight':
      if (
        !rtl.value &&
        getCursorPosition() === htmlElement.textElement.getInnerText().length
      ) {
        throttled.moveRight();
        handled = true;
      } else if (rtl.value && getCursorPosition() === 0) {
        throttled.moveLeft();
        handled = true;
      }
      break;
  }

  if (handled) {
    event.preventDefault();
  }
}

function onKeydownTextBox(event: KeyboardEvent) {
  const index = activeElements.value.indexOf(selectedElement.value!);
  const htmlElement = getElementComponent<InstanceType<typeof TextBox>>(index);
  if (htmlElement === undefined) {
    return;
  }

  let handled = false;
  switch (event.code) {
    case 'Tab':
      throttled.moveRight();
      handled = true;
      break;
    case 'ArrowLeft':
      if (!rtl.value && getCursorPosition() === 0) {
        throttled.moveLeft();
        handled = true;
      } else if (
        rtl.value &&
        getCursorPosition() ===
          htmlElement.getTextElement().getInnerText().length
      ) {
        throttled.moveRight();
        handled = true;
      }
      break;
    case 'ArrowRight':
      if (
        !rtl.value &&
        getCursorPosition() ===
          htmlElement.getTextElement().getInnerText().length
      ) {
        throttled.moveRight();
        handled = true;
      } else if (rtl.value && getCursorPosition() === 0) {
        throttled.moveLeft();
        handled = true;
      }
      break;
  }

  if (handled) {
    event.preventDefault();
  }
}

function onKeydownMac(event: KeyboardEvent) {
  if (handleEditShortcut(event)) {
    event.preventDefault();
  }
}

function handleEditShortcut(event: KeyboardEvent, canPaste: boolean = true) {
  if (!isPlatformShortcutPressed(event)) {
    return false;
  }

  switch (event.code) {
    case 'KeyA':
      document.execCommand('selectAll');
      return true;
    case 'KeyC':
      document.execCommand('copy');
      return true;
    case 'KeyV':
      if (!canPaste) {
        return false;
      }

      void pasteTextFromClipboard();
      return true;
    case 'KeyX':
      document.execCommand('cut');
      return true;
    case 'KeyY':
      if (!platformService.isMac) {
        document.execCommand('redo');
        return true;
      }

      return false;
    case 'KeyZ':
      if (platformService.isMac && event.shiftKey) {
        document.execCommand('redo');
        return true;
      }

      if (!event.shiftKey) {
        document.execCommand('undo');
        return true;
      }

      return false;
    default:
      return false;
  }
}

function handleDialogEditShortcut(event: KeyboardEvent) {
  return handleEditShortcut(
    event,
    isElectron() || isContentEditableTarget(event.target),
  );
}

function isPlatformShortcutPressed(event: KeyboardEvent) {
  return platformService.isMac ? event.metaKey : event.ctrlKey && !event.altKey;
}

function isContentEditableTarget(target: EventTarget | null) {
  const element =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  return (
    element != null &&
    ((element instanceof HTMLElement && element.isContentEditable) ||
      element.closest(
        '[contenteditable="true"], [contenteditable="plaintext-only"]',
      ) != null)
  );
}

function onKeyup(event: KeyboardEvent) {
  let handled = false;

  if (keyboardModifier.value === event.code) {
    keyboardModifier.value = null;
    handled = true;
  }

  if (handled) {
    event.preventDefault();
  }
}

/**
 * THE gate for putting score elements on the clipboard.
 *
 * Rich-text box content lives in the live CKEditor instance and is only synced
 * into `element.content` by an explicit flush (see `flushPendingRichTextEditors`).
 * `clone()` reads `element.content`, so we MUST flush before cloning or the
 * clipboard captures pre-edit content whenever the editor was never blurred.
 * Routing every copy/cut clone through here keeps the flush and the clone
 * inseparable -- a new clipboard path cannot forget the flush.
 */
function flushAndCloneForClipboard(
  elementsToClone: ScoreElement[],
): ScoreElement[] {
  flushPendingRichTextEditors(selectedWorkspace.value);
  return elementsToClone.map((x) => x.clone());
}

function createClipboardState(elementsToCopy: ScoreElement[]): ClipboardState {
  const elements = flushAndCloneForClipboard(elementsToCopy);
  const footnotes = captureFootnotes(score.value, elementsToCopy);
  const content = [
    ...elementsToCopy,
    ...footnotes.flatMap((body) => body.staff.elements),
  ];
  return {
    elements,
    footnotes,
    paragraphStyleIds: collectClipboardParagraphStyleIdsFromElements(content),
    paragraphStyles: collectClipboardParagraphStylesFromElements(
      content,
      score.value.paragraphStyles,
    ),
  };
}

const canCutCopySelected = computed(
  () => getSelectedNonEmptyElements().length > 0,
);

const canPasteSelected = computed(() =>
  canPasteIntoScoreSelection({
    clipboardLength: clipboard.value.elements.length,
    selectedElementIndex:
      selectedElement.value == null ? -1 : selectedElementIndex.value,
    selectionRange: selectionRange.value,
  }),
);

const canSelectAllElements = computed(() =>
  activeElements.value.some(
    (element) => element.elementType !== ElementType.Empty,
  ),
);

function getSelectedNonEmptyElements() {
  if (selectionRange.value != null) {
    return [...selectedRangeElements.value].filter(
      (element) => element.elementType !== ElementType.Empty,
    );
  }

  if (
    selectedElement.value != null &&
    selectedElement.value.elementType !== ElementType.Empty
  ) {
    return [selectedElement.value];
  }

  return [];
}

function onCutScoreElements() {
  if (selectionRange.value != null) {
    const start = Math.min(
      selectionRange.value.start,
      selectionRange.value.end,
    );

    const elementsToCut = getSelectedNonEmptyElements();

    clipboard.value = createClipboardState(elementsToCut);

    commandService.value.executeAsBatch(removalCommands(elementsToCut));

    refreshStaffLyrics();

    selectedElement.value =
      activeElements.value[Math.min(start, activeElements.value.length - 1)];

    save();
  } else if (
    selectedElement.value != null &&
    selectedElement.value.elementType !== ElementType.Empty
  ) {
    const currentIndex = selectedElementIndex.value;

    clipboard.value = createClipboardState([selectedElement.value]);

    removeScoreElement(selectedElement.value);

    selectedElement.value =
      activeElements.value[
        Math.min(currentIndex, activeElements.value.length - 1)
      ];

    save();
  }
}

function onCopyScoreElements() {
  const elementsToCopy = getSelectedNonEmptyElements();

  if (elementsToCopy.length > 0) {
    clipboard.value = createClipboardState(elementsToCopy);
  }
}

function cloneScoreElementForPaste(
  element: ScoreElement,
  includeLyrics: boolean,
  styleIdRemap: Map<string, string>,
) {
  const clone = element.clone({ includeLyrics });

  rewriteClipboardElementParagraphStyleIds(
    clone,
    score.value.paragraphStyles,
    styleIdRemap,
  );

  return clone;
}

function cloneClipboardForPaste(
  includeLyrics: boolean,
  styleIdRemap: Map<string, string>,
) {
  const elements = clipboard.value.elements.map((element) =>
    cloneScoreElementForPaste(element, includeLyrics, styleIdRemap),
  );
  const footnotes = prepareFootnotePaste(elements, clipboard.value.footnotes);
  for (const footnote of footnotes) {
    footnote.staff.elements.forEach((element) =>
      rewriteClipboardElementParagraphStyleIds(
        element,
        score.value.paragraphStyles,
        styleIdRemap,
      ),
    );
  }
  return { elements, footnotes };
}

function collectClipboardParagraphStylesForPaste(includeLyrics: boolean) {
  return collectClipboardParagraphStylesForPassageAndFootnotes(
    clipboard.value.elements,
    clipboard.value.footnotes.flatMap((body) => body.staff.elements),
    includeLyrics,
    clipboard.value.paragraphStyles,
  );
}

function footnotePasteCommands(footnotes: Footnote[]): Command[] {
  if (footnotes.length === 0) {
    return [];
  }
  return [
    new CommandFactory<Footnote>().create('add-to-collection', {
      collection: score.value.footnotes,
      elements: footnotes,
    }),
  ];
}

function onPasteScoreElements(includeLyrics: boolean) {
  if (!isMainStaff.value && clipboard.value.footnotes.length > 0) {
    toast.error(t(($) => $.menu.footnotes.nested, { ns: 'menu' }));
    return;
  }
  if (clipboard.value.elements.length === 0) {
    return;
  }
  if (selectionRange.value != null) {
    onPasteScoreElementsOverRange(includeLyrics, selectionRange.value);
  } else if (selectedElement.value != null) {
    switch (entryMode.value) {
      case EntryMode.Insert:
        onPasteScoreElementsInsert(includeLyrics);
        break;
      case EntryMode.Auto:
        onPasteScoreElementsAuto(includeLyrics);
        break;
      case EntryMode.Edit:
        onPasteScoreElementsEdit(includeLyrics);
        break;
    }
  }
}

// Pasting over several selected neumes replaces them, whatever the entry mode.
function onPasteScoreElementsOverRange(
  includeLyrics: boolean,
  range: ScoreElementSelectionRange,
) {
  const plan = planRangePasteOperation({
    elements: activeElements.value,
    selectionRange: range,
    clipboardLength: clipboard.value.elements.length,
  });
  if (plan === null) {
    return;
  }
  insertClipboardElements(
    includeLyrics,
    plan.insertAtIndex,
    removalCommands(
      plan.removalIndices.map((index) => activeElements.value[index]),
    ),
  );
}

function onPasteScoreElementsInsert(includeLyrics: boolean) {
  if (selectedElement.value == null) {
    return;
  }

  insertClipboardElements(
    includeLyrics,
    isLastElement(selectedElement.value)
      ? selectedElementIndex.value
      : selectedElementIndex.value + 1,
  );
}

function insertClipboardElements(
  includeLyrics: boolean,
  insertAtIndex: number,
  commandsBefore: Command[] = [],
) {
  const clipboardParagraphStyles =
    collectClipboardParagraphStylesForPaste(includeLyrics);
  const { importedParagraphStyles, styleIdRemap } =
    resolveClipboardParagraphStyles(
      clipboardParagraphStyles,
      score.value.paragraphStyles,
      clipboard.value.paragraphStyleIds,
    );
  const { elements: newElements, footnotes } = cloneClipboardForPaste(
    includeLyrics,
    styleIdRemap,
  );
  const commands: Command[] = [
    ...commandsBefore,
    ...footnotePasteCommands(footnotes),
  ];

  if (importedParagraphStyles.length > 0) {
    commands.push(
      scoreCommandFactory.create('update-properties', {
        target: score.value,
        newValues: {
          paragraphStyles: [
            ...score.value.paragraphStyles,
            ...importedParagraphStyles,
          ],
        },
      }),
    );
  }

  commands.push(
    scoreElementCommandFactory.create('add-to-collection', {
      elements: newElements,
      collection: activeElements.value,
      insertAtIndex,
    }),
  );

  runWithResizableParagraphStyleRecalc(() => {
    commandService.value.executeAsBatch(commands);
  });

  refreshStaffLyrics();

  selectedElement.value = newElements.at(-1)!;
  save();
}

function onPasteScoreElementsEdit(includeLyrics: boolean) {
  if (selectedElement.value == null || clipboard.value.elements.length === 0) {
    return;
  }

  const commands: Command[] = [];
  const clipboardParagraphStyles =
    collectClipboardParagraphStylesForPaste(includeLyrics);
  const { importedParagraphStyles, styleIdRemap } =
    resolveClipboardParagraphStyles(
      clipboardParagraphStyles,
      score.value.paragraphStyles,
      clipboard.value.paragraphStyleIds,
    );
  const { elements: pastedElements, footnotes } = cloneClipboardForPaste(
    includeLyrics,
    styleIdRemap,
  );
  commands.push(...footnotePasteCommands(footnotes));

  if (importedParagraphStyles.length > 0) {
    commands.push(
      scoreCommandFactory.create('update-properties', {
        target: score.value,
        newValues: {
          paragraphStyles: [
            ...score.value.paragraphStyles,
            ...importedParagraphStyles,
          ],
        },
      }),
    );
  }

  let currentIndex = selectedElementIndex.value;

  for (const clipboardElement of pastedElements) {
    const currentElement = activeElements.value[currentIndex];
    if (
      currentElement instanceof FootnoteAnchorElement &&
      clipboardElement instanceof FootnoteAnchorElement &&
      clipboardElement.footnoteId === null
    ) {
      transferFootnoteReference(currentElement, clipboardElement);
    } else if (currentElement !== undefined) {
      commands.push(...footnoteRemovalCommands(score.value, [currentElement]));
    }

    if (currentIndex >= activeElements.value.length - 1) {
      commands.push(
        scoreElementCommandFactory.create('add-to-collection', {
          elements: [clipboardElement],
          collection: activeElements.value,
          insertAtIndex: currentIndex,
        }),
      );
    } else {
      if (currentElement.elementType === clipboardElement.elementType) {
        switch (currentElement.elementType) {
          case ElementType.Note:
            if (
              !shallowEquals(
                (currentElement as NoteElement).getClipboardProperties(
                  includeLyrics,
                ),
                (clipboardElement as NoteElement).getClipboardProperties(
                  includeLyrics,
                ),
              )
            ) {
              commands.push(
                noteElementCommandFactory.create('update-properties', {
                  target: currentElement as NoteElement,
                  newValues: (
                    clipboardElement as NoteElement
                  ).getClipboardProperties(includeLyrics),
                }),
              );
            }
            break;
          case ElementType.Tempo:
            if (
              !shallowEquals(
                (currentElement as TempoElement).getClipboardProperties(),
                (clipboardElement as TempoElement).getClipboardProperties(),
              )
            ) {
              commands.push(
                tempoCommandFactory.create('update-properties', {
                  target: currentElement as TempoElement,
                  newValues: (
                    clipboardElement as TempoElement
                  ).getClipboardProperties(),
                }),
              );
            }
            break;
          case ElementType.Martyria:
            if (
              !shallowEquals(
                (currentElement as MartyriaElement).getClipboardProperties(),
                (clipboardElement as MartyriaElement).getClipboardProperties(),
              )
            ) {
              commands.push(
                martyriaCommandFactory.create('update-properties', {
                  target: currentElement as MartyriaElement,
                  newValues: (
                    clipboardElement as MartyriaElement
                  ).getClipboardProperties(),
                }),
              );
            }
            break;
          case ElementType.DropCap:
            if (
              !shallowEquals(
                (currentElement as DropCapElement).getClipboardProperties(),
                (clipboardElement as DropCapElement).getClipboardProperties(),
              )
            ) {
              commands.push(
                dropCapCommandFactory.create('update-properties', {
                  target: currentElement as DropCapElement,
                  newValues: (
                    clipboardElement as DropCapElement
                  ).getClipboardProperties(),
                }),
              );
            }
            break;
          case ElementType.ModeKey:
            if (
              !shallowEquals(
                (currentElement as ModeKeyElement).getClipboardProperties(),
                (clipboardElement as ModeKeyElement).getClipboardProperties(),
              )
            ) {
              commands.push(
                modeKeyCommandFactory.create('update-properties', {
                  target: currentElement as ModeKeyElement,
                  newValues: (
                    clipboardElement as ModeKeyElement
                  ).getClipboardProperties(),
                }),
              );
            }
            break;
          case ElementType.TextBox:
            if (
              !shallowEquals(
                (currentElement as TextBoxElement).getClipboardProperties(),
                (clipboardElement as TextBoxElement).getClipboardProperties(),
              )
            ) {
              commands.push(
                textBoxCommandFactory.create('update-properties', {
                  target: currentElement as TextBoxElement,
                  newValues: (
                    clipboardElement as TextBoxElement
                  ).getClipboardProperties(),
                }),
              );
            }
            break;
          case ElementType.RichTextBox:
            if (
              !shallowEquals(
                (currentElement as RichTextBoxElement).getClipboardProperties(),
                (
                  clipboardElement as RichTextBoxElement
                ).getClipboardProperties(),
              )
            ) {
              commands.push(
                new CommandFactory<RichTextBoxElement>().create(
                  'update-properties',
                  {
                    target: currentElement as RichTextBoxElement,
                    newValues: (
                      clipboardElement as RichTextBoxElement
                    ).getClipboardProperties(),
                  },
                ),
              );
            }
            break;
        }
      } else {
        commands.push(
          scoreElementCommandFactory.create('replace-element-in-collection', {
            element: clipboardElement,
            collection: activeElements.value,
            replaceAtIndex: currentIndex,
          }),
        );
      }
    }

    currentIndex++;
  }

  if (commands.length > 0) {
    runWithResizableParagraphStyleRecalc(() => {
      if (commands.length > 1) {
        commandService.value.executeAsBatch(commands);
      } else {
        commandService.value.execute(commands[0]);
      }
    });
    refreshStaffLyrics();
  }

  save();
}

function onPasteScoreElementsAuto(includeLyrics: boolean) {
  moveRight();
  const currentIndex = selectedElementIndex.value;

  onPasteScoreElementsEdit(includeLyrics);

  // Set the selected element to the last element that was pasted
  selectedElement.value =
    activeElements.value[currentIndex + clipboard.value.elements.length - 1];
}

function getLyricLength(element: NoteElement) {
  return getLyricsComponent(
    activeElements.value.indexOf(element),
  )!.getInnerText().length;
}

function getNextScoreElement(element: ScoreElement) {
  return activeElements.value[element.index + 1] ?? null;
}

function isNavigableElement(element: ScoreElement) {
  return (
    navigableElements.includes(element.elementType) ||
    (selectedWorkspace.value.activeFootnoteId !== null &&
      element.elementType === ElementType.RichTextBox)
  );
}

function moveLeft() {
  let index = -1;

  if (selectedElement.value) {
    index = activeElements.value.indexOf(selectedElement.value);
  } else if (selectionRange.value) {
    index = selectionRange.value.end;
  }

  if (index - 1 >= 0 && isNavigableElement(activeElements.value[index - 1])) {
    // If the currently selected element is a drop cap or text box, blur it first
    if (selectedElement.value?.elementType === ElementType.DropCap) {
      getElementComponent<InstanceType<typeof DropCap>>(index)!.blur();
    } else if (selectedElement.value?.elementType === ElementType.TextBox) {
      getElementComponent<InstanceType<typeof TextBox>>(index)!.blur();
    }

    selectedElement.value = activeElements.value[index - 1];

    // If the newly selected element is a drop cap or text box, focus it
    if (selectedElement.value.elementType === ElementType.DropCap) {
      getElementComponent<InstanceType<typeof DropCap>>(index - 1)!.focus();
    } else if (selectedElement.value.elementType === ElementType.TextBox) {
      getElementComponent<InstanceType<typeof TextBox>>(index - 1)!.focus();
    } else if (selectedElement.value instanceof RichTextBoxElement) {
      focusSelectedRichTextBoxEditor(selectedElement.value);
    }

    return true;
  }

  return false;
}

function moveRight() {
  let index = -1;

  if (selectedElement.value) {
    index = activeElements.value.indexOf(selectedElement.value);
  } else if (selectionRange.value) {
    index = selectionRange.value.end;
  }

  if (
    index >= 0 &&
    index + 1 < activeElements.value.length &&
    isNavigableElement(activeElements.value[index + 1])
  ) {
    // If the currently selected element is a drop cap, blur it first
    if (selectedElement.value?.elementType === ElementType.DropCap) {
      getElementComponent<InstanceType<typeof DropCap>>(index)!.blur();
    } else if (selectedElement.value?.elementType === ElementType.TextBox) {
      getElementComponent<InstanceType<typeof TextBox>>(index)!.blur();
    }

    selectedElement.value = activeElements.value[index + 1];

    // If the newly selected element is a drop cap, focus it
    if (selectedElement.value.elementType === ElementType.DropCap) {
      getElementComponent<InstanceType<typeof DropCap>>(index + 1)!.focus();
    } else if (selectedElement.value.elementType === ElementType.TextBox) {
      getElementComponent<InstanceType<typeof TextBox>>(index + 1)!.focus();
    } else if (selectedElement.value instanceof RichTextBoxElement) {
      focusSelectedRichTextBoxEditor(selectedElement.value);
    }

    return true;
  }

  return false;
}

function moveSelectionLeft() {
  if (selectionRange.value != null) {
    if (
      selectionRange.value.end > 0 &&
      navigableElements.includes(
        activeElements.value[selectionRange.value.end - 1].elementType,
      )
    ) {
      setSelectionRange(activeElements.value[selectionRange.value.end - 1]);
    }
  } else if (
    selectedElement.value != null &&
    selectedElementIndex.value > 0 &&
    navigableElements.includes(
      activeElements.value[selectedElementIndex.value - 1].elementType,
    )
  ) {
    setSelectionRange(activeElements.value[selectedElementIndex.value - 1]);
  }
}

function moveSelectionRight() {
  if (selectionRange.value != null) {
    if (
      selectionRange.value.end + 1 < activeElements.value.length - 1 &&
      navigableElements.includes(
        activeElements.value[selectionRange.value.end + 1].elementType,
      )
    ) {
      setSelectionRange(activeElements.value[selectionRange.value.end + 1]);
    }
  } else if (
    selectedElement.value != null &&
    selectedElementIndex.value + 1 < activeElements.value.length - 1 &&
    navigableElements.includes(
      activeElements.value[selectedElementIndex.value + 1].elementType,
    )
  ) {
    setSelectionRange(activeElements.value[selectedElementIndex.value + 1]);
  }
}

function getNextLyricBoxIndex() {
  if (selectedLyrics.value) {
    const currentIndex = activeElements.value.indexOf(selectedLyrics.value);

    // Find the index of the next note
    for (let i = currentIndex + 1; i < activeElements.value.length; i++) {
      if (activeElements.value[i].elementType === ElementType.Note) {
        return i;
      }
    }
  }

  return -1;
}

function moveToNextLyricBox(clearMelisma: boolean = false) {
  const current = selectedLyrics.value;
  const nextIndex = getNextLyricBoxIndex();
  if (current === null || nextIndex < 0) {
    return false;
  }
  return moveToLyricBox(current, activeElements.value[nextIndex], clearMelisma);
}

function moveToLyricBox(
  current: NoteElement,
  destination: ScoreElement,
  clearMelisma = false,
) {
  const currentBox = getLyricsComponentForElement(current);
  if (currentBox === undefined) {
    return false;
  }

  // Commit before moving focus. Repagination can remount the destination.
  const workspace = selectedWorkspace.value;
  const source = currentBox.htmlElement;
  const initialFocus = document.activeElement;
  updateLyrics(current, currentBox.getInnerText(), clearMelisma);

  const isCurrent = () =>
    workspace === selectedWorkspace.value &&
    selectedLyrics.value === current &&
    activeElements.value.includes(destination);
  const canMoveFocus = () =>
    isCurrent() &&
    document.hasFocus() &&
    (document.activeElement === initialFocus ||
      (document.activeElement === document.body && !source.isConnected));
  const focusDestination = () => {
    const component = getLyricsComponentForElement(destination);
    component?.focus(true);
    return component !== undefined;
  };
  const revealDestinationPage = async () => {
    const page = pages.value[destination.page - 1];
    if (page !== undefined && !page.isVisible) {
      page.isVisible = true;
      await nextTick();
    }
  };
  nextTick(async () => {
    if (!canMoveFocus() || focusDestination()) {
      return;
    }
    await revealDestinationPage();
    if (canMoveFocus()) {
      focusDestination();
    }
  });

  return true;
}

function moveToPreviousLyricBox() {
  const current = selectedLyrics.value;
  if (current === null) {
    return false;
  }

  const currentIndex = activeElements.value.indexOf(current);
  for (let i = currentIndex - 1; i >= 0; i--) {
    const destination = activeElements.value[i];
    if (destination.elementType === ElementType.Note) {
      const component = getLyricsComponentForElement(destination);
      if (component !== undefined) {
        component.focus(true);
        return true;
      }
      return moveToLyricBox(current, destination);
    }
  }

  return false;
}

function calculatePageNumber() {
  let maxPercentage = 0;
  let maxPercentageIndex = -1;

  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;

  for (let pageIndex = 0; pageIndex < pageCount.value; pageIndex++) {
    const rect = (pagesRef.value as Element[])[
      pageIndex
    ].getBoundingClientRect();

    const percentage =
      Math.max(
        0,
        rect.top > 0
          ? Math.min(rect.height, viewportHeight - rect.top)
          : rect.bottom < viewportHeight
            ? rect.bottom
            : viewportHeight,
      ) / rect.height;

    if (percentage > maxPercentage) {
      maxPercentage = percentage;
      maxPercentageIndex = pageIndex;
    }
  }

  if (maxPercentageIndex >= 0) {
    currentPageNumber.value = maxPercentageIndex + 1;
  }
}

function layoutOptions() {
  return { collectDiagnostics: shouldCollectLayoutDiagnostics.value };
}

async function runLiveSettlement(
  workspace: Workspace,
  { isCurrent, measure }: LiveLayoutTrial,
): Promise<LiveLayoutOutcome> {
  const source = toRaw(workspace);
  const { score } = source;
  const owner = selectedRichTextBoxElement.value;
  // Include in-progress typing without committing it into score history.
  const liveContent = owner == null ? {} : getPendingRichTextBoxUpdates(owner);
  if (
    owner !== null &&
    isActiveEditorForOwner(owner) &&
    hasPendingFootnotePaste(owner, liveContent)
  ) {
    return 'deferred';
  }
  const rawOwner = owner == null ? null : toRaw(owner);
  const contentKeys = RICH_TEXT_BOX_CONTENT_KEYS.filter(
    (key) => liveContent[key] !== undefined,
  );
  const options = layoutOptions();
  const result = await measure(options, (copies) => {
    const trialOwner = rawOwner == null ? undefined : copies.get(rawOwner);
    if (trialOwner instanceof RichTextBoxElement) {
      for (const key of contentKeys) {
        trialOwner[key] = liveContent[key] ?? trialOwner[key];
      }
    }
  });
  if (!isCurrent()) {
    return 'superseded';
  }

  // Keep focused plain-text editors mounted until blur commits their drafts.
  const focused = document.activeElement;
  if (
    focused?.matches('.drop-cap, .text-box') &&
    pageBackgroundRef.value?.contains(focused)
  ) {
    return 'deferred';
  }

  const activeBox = selectedRichTextBoxElement.value;
  if (
    !printMode.value &&
    activeBox != null &&
    isActiveEditorForOwner(activeBox)
  ) {
    const activeRaw = toRaw(activeBox);
    const trialBox = result.copies.get(activeRaw);
    // The live component is keyed under its page and line. Defer moves
    // until blur so publishing cannot destroy the active CKEditor.
    const pageIndex = activeRaw.page - 1;
    const lineIndex =
      pages.value[pageIndex]?.allLines.findIndex((line) =>
        line.elements.some((element) => toRaw(element) === activeRaw),
      ) ?? -1;
    if (
      score.headersAndFooters.includes(activeRaw) ||
      (lineIndex >= 0 &&
        (trialBox === undefined ||
          !result.pages[pageIndex]?.allLines[lineIndex]?.elements.includes(
            trialBox,
          )))
    ) {
      return 'deferred';
    }
  }

  const lyricSelection = captureSelectedLyricSelection(true);
  const resized = result.applyHeights();
  // Replay only the settled pass on the original elements. Preserve their
  // identities and compare update flags with the last published geometry.
  const trialOwner = rawOwner == null ? undefined : result.copies.get(rawOwner);
  const previousContent =
    rawOwner == null ? [] : contentKeys.map((key) => rawOwner[key]);
  let processedPages: Page[];
  try {
    if (rawOwner !== null && trialOwner instanceof RichTextBoxElement) {
      for (const key of contentKeys) {
        rawOwner[key] = trialOwner[key];
      }
    }
    processedPages = LayoutService.processPages(source, {
      ...options,
      breaksBefore: result.breaksBefore,
    });
  } finally {
    if (rawOwner !== null) {
      contentKeys.forEach((key, index) => {
        rawOwner[key] = previousContent[index];
      });
    }
  }
  for (const box of resized) {
    box.updated = true;
  }
  publishLayout(processedPages, activeBox, lyricSelection);
  return 'settled';
}

function save() {
  // Settling scores used to publish only through settlement, which keeps an
  // uncommitted lyric draft across a remount. Keep that for them; other scores
  // keep their previous synchronous behavior, which never restored drafts.
  publishAndSettleLayout(settleFootnoteReferences.value);
}

// After a lyric commit, the focused box no longer holds a draft. Its committed
// text can differ from the typed text (e.g. locked lyrics reassign syllables),
// so restoring the typed text would overwrite the model.
function saveCommittedLyrics() {
  publishAndSettleLayout(false);
}

function publishAndSettleLayout(preserveLyricDraft: boolean) {
  refineLayoutDebounced.cancel({ upcomingOnly: true });
  // Always publish a layout immediately. Settlement only refines it.
  const workspace = toRaw(selectedWorkspace.value);
  const lyricSelection = captureSelectedLyricSelection(preserveLyricDraft);
  publishLayout(layoutView(workspace), null, lyricSelection);
  liveLayout.refresh(workspace);

  persistLayoutRecovery();
}

function layoutView(workspace: Workspace) {
  if (!reflowActive.value) {
    return LayoutService.processPages(workspace, layoutOptions());
  }
  const pageSetup = toRaw(viewScore.value.pageSetup);
  return reflowHeights.apply(workspace.score, () => {
    const reflowed = LayoutService.processPages(
      {
        score: withPageSetup(workspace.score, pageSetup),
        get nextId() {
          return workspace.nextId;
        },
      },
      layoutOptions(),
    );
    for (const page of reflowed) {
      reflowPageHeights.set(page, getContentBottom(page, pageSetup));
    }
    return reflowed;
  });
}

// The first visible element and where it is, so that wrapping the score again
// keeps the same music on screen.
function captureReadingPosition() {
  const container = pageBackgroundRef.value;
  const top = container?.getBoundingClientRect().top;
  const box =
    top === undefined
      ? undefined
      : [...container!.querySelectorAll<HTMLElement>('.element-box')].find(
          (candidate) => candidate.getBoundingClientRect().bottom > top + 1,
        );
  const index = Number(box?.dataset.scoreElementIndex);
  if (box === undefined || box.dataset.scoreStaffId !== '' || index === 0) {
    return null;
  }
  return {
    element: score.value.staff.elements[index],
    offset: box.getBoundingClientRect().top - top!,
  };
}

function restoreReadingPosition(
  position: ReturnType<typeof captureReadingPosition>,
) {
  if (position === null) {
    return;
  }
  void nextTick(() => {
    const container = pageBackgroundRef.value;
    const page = pagesRef.value?.[position.element.page - 1];
    if (container && page) {
      const pageTop =
        page.getBoundingClientRect().top -
        container.getBoundingClientRect().top +
        container.scrollTop;
      container.scrollTop =
        pageTop + position.element.y * zoom.value - position.offset;
    }
  });
}

watch(
  reflowWidth,
  () => {
    if (isLoading.value) {
      return;
    }
    const position = captureReadingPosition();
    save();
    if (reflowActive.value) {
      zoomFitMode.value = 'page-width';
      performZoomToFit();
    }
    restoreReadingPosition(position);
  },
  { flush: 'sync' },
);

function updateScoreAreaWidth() {
  const element = pageBackgroundRef.value;
  // The score has no width while the home page covers it.
  if (element != null && element.clientWidth > 0) {
    const style = getComputedStyle(element);
    scoreAreaWidth.value =
      element.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
  }
}

// After a pinch or a zoom command, wrap the lines to the screen at that size.
function commitReflowZoom() {
  if (reflowActive.value && pinch === null && zoomFitMode.value === null) {
    phoneReflowScale.value = clamp(zoom.value, 0.6, 3);
    zoomFitMode.value = 'page-width';
    void nextTick(performZoomToFit);
  }
}

function setPhoneReflow(enabled: boolean) {
  phoneReflow.value = enabled;
  zoomFitMode.value = 'page-width';
  void nextTick(performZoomToFit);
}

function getReflowHeight(element: MeasuredTextBox) {
  return reflowHeights.get(element);
}

function updateReflowHeight(element: MeasuredTextBox, height: number) {
  if (reflowHeights.set(element, height)) {
    reflowTallestBox.value = Math.max(reflowTallestBox.value, height);
    saveDebounced();
  }
}

// Keeps a height measured at the phone's width out of the score itself.
function takeReflowHeight<T extends MeasuredTextBox>(
  element: T,
  newValues: Partial<T>,
): Partial<T> {
  const { height, ...rest } = newValues;
  if (!reflowActive.value || height === undefined) {
    return newValues;
  }
  updateReflowHeight(element, height);
  return rest as Partial<T>;
}

// Runs an export with the score's own pages instead of the phone's lines.
async function withPageLayout<T>(run: () => Promise<T>) {
  pageLayoutForced.value = true;
  try {
    // Pages that were never on screen still have unmeasured text boxes. Mount
    // them all and let the boxes report their height at the page's width.
    pages.value.forEach((page) => (page.isVisible = true));
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 600));
    return await run();
  } finally {
    pageLayoutForced.value = false;
  }
}

function publishLayout(
  processedPages: Page[],
  activeBox: RichTextBoxElement | null,
  lyricSelection: ReturnType<typeof captureSelectedLyricSelection>,
) {
  const visiblePages = pages.value
    .map((_, i) => i)
    .filter((i) => pages.value[i].isVisible);
  const activeRaw = activeBox === null ? null : toRaw(activeBox);

  if (
    inspectorContext.value.kind === 'martyria' &&
    inspectorContext.value.element.updated
  ) {
    toolbarMartyriaLayoutRevision.value++;
  }

  // Set page visibility for the newly processed pages
  processedPages.forEach(
    (x, index) => (x.isVisible = visiblePages.includes(index)),
  );
  if (lyricSelection?.draft !== undefined) {
    const lyricPage = processedPages[lyricSelection.element.page - 1];
    if (lyricPage !== undefined) {
      lyricPage.isVisible = true;
    }
  }

  // Only re-render elements that are visible and that have been updated by processPages
  processedPages
    .filter((x) => x.isVisible)
    .forEach((page) => {
      page.allLines.forEach((line) =>
        line.elements
          .filter((x) => x.updated && x !== activeRaw)
          .forEach((element) => {
            element.keyHelper++;
          }),
      );
    });

  // Re-render headers and footers if they changed
  score.value.headersAndFooters
    .filter((x) => x.updated && toRaw(x) !== activeRaw)
    .forEach((element) => {
      element.keyHelper++;
    });

  pages.value = processedPages;

  if (lyricSelection != null) {
    nextTick(() => {
      restoreLyricSelection(lyricSelection);
    });
  }
}

function persistLayoutRecovery() {
  // Persist a background recovery snapshot. This deliberately serializes
  // WITHOUT flushing the live rich-text editors: `save()` runs frequently --
  // often via the 250 ms-debounced `saveDebounced` (e.g. on every height change
  // while editing) -- and flushing here would force a getData() + full layout
  // round-trip each time (updateRichTextBox calls save(), so it would also
  // re-enter). The trade is intentional -- the snapshot may lag the in-editor
  // text by one flush, which is corrected on the next blur or explicit save;
  // the authoritative save (saveWorkspace ->
  // prepareWorkspaceForSerialization) always flushes first.
  if (isBrowser.value) {
    const workspaceLocalStorage = {
      id: selectedWorkspace.value.id,
      score: JSON.stringify(SaveService.SaveScoreToJson(score.value)),
      filePath: currentFilePath.value,
      tempFileName: selectedWorkspace.value.tempFileName,
      hasUnsavedChanges: hasUnsavedChanges.value,
      libraryId: selectedWorkspace.value.libraryId,
    } as WorkspaceLocalStorage;

    localStorage.setItem(
      `workspace-${selectedWorkspace.value.id}`,
      JSON.stringify(workspaceLocalStorage),
    );

    if (selectedWorkspace.value.libraryId != null && hasUnsavedChanges.value) {
      scheduleLibrarySave(selectedWorkspace.value as Workspace);
    }
  } else {
    if (selectedWorkspace.value.hasUnsavedChanges) {
      scheduleRecoverySnapshot(selectedWorkspace.value);
    } else if (!selectedWorkspace.value.isRecovered) {
      void discardRecoverySnapshot(selectedWorkspace.value.id);
    }
  }
}

async function load() {
  if (isBrowser.value) {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith('workspace-')) {
        try {
          const localStorageWorkspace: WorkspaceLocalStorage = JSON.parse(
            localStorage.getItem(key)!,
          );
          const workspace = new Workspace();
          workspace.id = localStorageWorkspace.id;
          const { score, repairedFootnoteReferences } =
            SaveService.LoadScoreFromJsonWithRepairs(
              JSON.parse(localStorageWorkspace.score),
            );
          workspace.hasUnsavedChanges =
            localStorageWorkspace.hasUnsavedChanges ||
            repairedFootnoteReferences;
          workspace.filePath = localStorageWorkspace.filePath;
          workspace.tempFileName = localStorageWorkspace.tempFileName;
          workspace.libraryId = localStorageWorkspace.libraryId ?? null;
          workspace.score = score;

          addWorkspace(workspace);
        } catch (error) {
          // Keep the stored copy: it may be the only copy of unsaved work, and
          // a later version of the app may be able to open it.
          console.error(error);
        }
      }
    });

    if (workspaces.value.length > 0) {
      selectedWorkspace.value = workspaces.value[0] as Workspace;
      return;
    }
  }

  // First, try to load files passed in on the command line.
  // If there are none, then create a default workspace.
  const openWorkspaceResults = await ipcService.openWorkspaceFromArgv();

  if (openWorkspaceResults.silentPdf) {
    for (const file of openWorkspaceResults.files.filter((x) => x.success)) {
      if (!openScore(file)) {
        continue;
      }
      await onFileMenuExportAsPdf();
      removeWorkspace(selectedWorkspace.value);
    }
  }

  if (openWorkspaceResults.silentHtml) {
    for (const file of openWorkspaceResults.files.filter((x) => x.success)) {
      if (!openScore(file)) {
        continue;
      }
      await onFileMenuExportAsHtml();
      removeWorkspace(selectedWorkspace.value);
    }
  }

  if (openWorkspaceResults.silentLatex) {
    for (const file of openWorkspaceResults.files.filter((x) => x.success)) {
      const options = new LatexExporterOptions();
      options.includeModeKeys =
        openWorkspaceResults.silentLatexIncludeModeKeys ?? false;
      options.includeTextBoxes =
        openWorkspaceResults.silentLatexIncludeTextBoxes ?? false;
      if (!openScore(file)) {
        continue;
      }
      await nextTick();
      const workspace = selectedWorkspace.value;
      await ipcService.exportWorkspaceAsLatex(
        workspace,
        workspace.score.footnotes.length > 0
          ? null
          : JSON.stringify(
              latexExporter.export(
                pages.value,
                workspace.score.pageSetup,
                workspace.score.paragraphStyles,
                options,
              ),
              null,
              2,
            ),
      );
      removeWorkspace(selectedWorkspace.value);
    }
  }

  if (
    openWorkspaceResults.silentPdf ||
    openWorkspaceResults.silentLatex ||
    openWorkspaceResults.silentHtml
  ) {
    await ipcService.exitApplication();
  }

  openWorkspaceResults.files
    .filter((x) => x.success)
    .forEach((x) => openScore(x));

  if (
    !openWorkspaceResults.silentPdf &&
    !openWorkspaceResults.silentHtml &&
    !openWorkspaceResults.silentLatex
  ) {
    const recoveryResults = await ipcService.listRecoveryCandidates();
    const { autoRecoveryCandidates, pendingRecoveryCandidates } =
      classifyRecoveryCandidates(recoveryResults.candidates);

    if (autoRecoveryCandidates.length > 0) {
      for (const candidate of autoRecoveryCandidates) {
        const workspace = openRecoveryCandidate(candidate);

        if (
          workspace != null &&
          candidate.sourceMatches &&
          !workspace.hasUnsavedChanges
        ) {
          workspace.isRecovered = false;
          await discardRecoverySnapshot(workspace.id);
        }
      }
    }

    recoveryCandidates.value = pendingRecoveryCandidates;
    recoveryDialogIsOpen.value = pendingRecoveryCandidates.length > 0;
  }

  // Select the first restored workspace that lays out. One that cannot is
  // dropped, like any other workspace that fails to open. Detaching never
  // selects a replacement: the next pass, or the new score below, does.
  for (const workspace of [...workspaces.value] as Workspace[]) {
    try {
      selectWorkspaceOrRestore(workspace, () => detachWorkspace(workspace));
      return;
    } catch (error) {
      showOpenFailedToast(error);
    }
  }

  const workspace = new Workspace();
  workspace.tempFileName = getTempFilename();
  workspace.score = createDefaultScore();

  addWorkspace(workspace);
  selectedWorkspace.value = workspace;

  selectedElement.value =
    score.value.staff.elements[score.value.staff.elements.length - 1];
}

/**
 * THE gate for explicit serialization -- save, save-as, print, and the
 * PDF/PNG/HTML/MusicXML/LaTeX exporters all route through here. Rich-text content
 * is live in the editor and stale in `element.content` until flushed, so any path
 * that serializes the score for persistence or export MUST call this first.
 *
 * The debounced autosave in `save()` deliberately does NOT come through here -- see
 * the comment there.
 */
function prepareWorkspaceForSerialization(workspace: Workspace) {
  flushPendingRichTextEditors(workspace);
  flushLyricsAssignment(workspace);

  for (const staff of workspace.score.staves) {
    if (!staff.lyrics.locked) {
      extractStaffLyrics(workspace, staff);
    }
  }
}

function getRecoverySnapshotArgs(workspace: Workspace): RecoverySnapshotArgs {
  return {
    workspaceId: workspace.id,
    filePath: workspace.filePath,
    tempFileName: workspace.tempFileName,
    hasUnsavedChanges: workspace.hasUnsavedChanges,
    preserveCurrentSnapshot: workspace.isRecovered,
    score: JSON.stringify(SaveService.SaveScoreToJson(workspace.score)),
    sourceMtimeMs: workspace.sourceMtimeMs,
    sourceSize: workspace.sourceSize,
  };
}

function scheduleRecoverySnapshot(workspace: Workspace) {
  if (
    isBrowser.value ||
    workspace == null ||
    editorAutomation.ownsPrivateWorkspace(workspace)
  ) {
    return;
  }

  clearRecoverySnapshotTimer(workspace.id);

  recoverySnapshotTimers.set(
    workspace.id,
    window.setTimeout(() => {
      recoverySnapshotTimers.delete(workspace.id);
      void persistRecoverySnapshot(workspace);
    }, 1500),
  );
}

function clearRecoverySnapshotTimer(workspaceId: string) {
  const existingTimer = recoverySnapshotTimers.get(workspaceId);

  if (existingTimer != null) {
    window.clearTimeout(existingTimer);
    recoverySnapshotTimers.delete(workspaceId);
  }
}

async function persistRecoverySnapshot(workspace: Workspace) {
  if (editorAutomation.ownsPrivateWorkspace(workspace)) {
    return;
  }
  if (isBrowser.value) {
    return;
  }

  const snapshot = getRecoverySnapshotArgs(workspace);

  if (!snapshot.hasUnsavedChanges && !workspace.isRecovered) {
    await ipcService.discardRecoverySnapshot(workspace.id);
    return;
  }

  const result = await ipcService.saveRecoverySnapshot(snapshot);

  if (!result.success) {
    console.error(result.errorMessage ?? 'Unable to save recovery snapshot.');
  }
}

async function discardRecoverySnapshot(workspaceId: string) {
  if (isBrowser.value) {
    return true;
  }

  clearRecoverySnapshotTimer(workspaceId);

  const result = await ipcService.discardRecoverySnapshot(workspaceId);

  if (!result.success) {
    console.error(
      result.errorMessage ?? 'Unable to discard recovery snapshot.',
    );
  }
  return result.success;
}

function saveWorkspace(workspace: Workspace) {
  return saveWorkspaceWithRevision(workspace, () =>
    ipcService.saveWorkspace(workspace),
  );
}

function saveWorkspaceAs(workspace: Workspace) {
  return saveWorkspaceWithRevision(workspace, () =>
    ipcService.saveWorkspaceAs(workspace),
  );
}

function saveWorkspaceWithRevision<T extends DocumentSaveResult>(
  workspace: Workspace,
  persist: () => Promise<T>,
) {
  return saveDocument(workspace, persist, {
    prepare: prepareWorkspaceForSerialization,
    saved: async (workspace) => {
      await discardRecoverySnapshot(workspace.id);
    },
    recover: persistRecoverySnapshot,
  });
}

const closingWorkspaceIds = new Set<string>();
async function closeWorkspace(workspace: Workspace) {
  if (closingWorkspaceIds.has(workspace.id)) {
    return false;
  }
  closingWorkspaceIds.add(workspace.id);
  try {
    return await closeWorkspaceImpl(workspace);
  } finally {
    closingWorkspaceIds.delete(workspace.id);
  }
}

async function closeWorkspaceImpl(workspace: Workspace) {
  let shouldClose = true;
  let shouldDiscardRecoverySnapshot = false;
  let savedDuringClose = false;

  flushPendingRichTextEditors(workspace);

  // A library score saves itself, so closing it never asks.
  if (workspace.libraryId != null && workspace.hasUnsavedChanges) {
    clearTimeout(librarySaveTimers.get(workspace.id));
    librarySaveTimers.delete(workspace.id);
    await saveToLibrary(workspace);
  }

  if (workspace.hasUnsavedChanges) {
    prepareWorkspaceForSerialization(workspace);
    await persistRecoverySnapshot(workspace);
  }

  if (workspace.hasUnsavedChanges) {
    const fileName =
      workspace.filePath != null
        ? getFileNameFromPath(workspace.filePath)
        : workspace.tempFileName;

    let dialogResult: ShowMessageBoxReplyArgs;

    if (ipcService.isShowMessageBoxSupported()) {
      dialogResult = await ipcService.showMessageBox({
        title: import.meta.env.VITE_TITLE,
        message: `Do you want to save the changes you made to ${fileName}?`,
        detail: "Your changes will be lost if you don't save them.",
        type: 'warning',
        buttons: ['Save', "Don't Save", 'Cancel'],
      });
    } else {
      dialogResult = {
        response: confirm(
          `${fileName} has unsaved changes. Are you sure you want to close it?`,
        )
          ? 1
          : 2,
        checkboxChecked: false,
      };
    }

    if (dialogResult.response === 0) {
      // User chose "Save"
      try {
        const saveResult =
          workspace.filePath != null
            ? await saveWorkspace(workspace)
            : await saveWorkspaceAs(workspace);

        // A completed write must not close over edits made while saving.
        shouldClose = saveResult.success && saveResult.savedContentUnchanged;
        savedDuringClose = shouldClose;

        if (!saveResult.success && !saveResult.canceled) {
          showReplyErrorToast(
            t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
            saveResult,
            t(($) => $.toast.editor.saveFailedDescription, { ns: 'toast' }),
          );
        }
      } catch (error) {
        console.error(error);
        shouldClose = false;
        showErrorToast(
          t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
          error,
          {
            fallback: t(($) => $.toast.editor.saveFailedDescription, {
              ns: 'toast',
            }),
          },
        );
      }
    } else if (dialogResult.response === 1) {
      // User chose "Don't Save", so discard any recovery snapshot.
      shouldDiscardRecoverySnapshot = true;
    } else if (dialogResult.response === 2) {
      // User chose "Cancel", so don't close the workspace.
      shouldClose = false;
    }
  }

  if (shouldClose) {
    // Successful saves already cleaned up recovery and checked for newer edits.
    if (
      !savedDuringClose &&
      (shouldDiscardRecoverySnapshot || !workspace.isRecovered)
    ) {
      await discardRecoverySnapshot(workspace.id);
    }

    // If using the browser, remove the item from local storage
    if (isBrowser.value) {
      localStorage.removeItem(`workspace-${workspace.id}`);
    }

    // If the last tab has closed, then exit
    if (workspaces.value.length == 1) {
      await ipcService.exitApplication();
    }

    removeWorkspace(workspace);
  }

  return shouldClose;
}

async function onCloseWorkspaces(args: CloseWorkspacesArgs) {
  const workspacesToClose: Workspace[] = workspaces.value.filter(
    (workspace) => {
      const index: number = tabs.value.findIndex((x) => x.key === workspace.id);

      const pivot: number = args.workspaceId
        ? tabs.value.findIndex((x) => x.key === args.workspaceId)
        : tabs.value.findIndex((x) => x.key === selectedWorkspace.value.id);

      switch (args.disposition) {
        case CloseWorkspacesDisposition.SELF:
          return index === pivot;
        case CloseWorkspacesDisposition.OTHERS:
          return index !== pivot;
        case CloseWorkspacesDisposition.LEFT:
          return index < pivot;
        case CloseWorkspacesDisposition.RIGHT:
          return index > pivot;
        default:
          throw new Error(`Error: Unknown disposition ${args.disposition}.`);
      }
    },
  ) as Workspace[];

  for (const workspaceToClose of workspacesToClose) {
    if (!(await closeWorkspace(workspaceToClose))) {
      // The user vetoed the operation.
      break;
    }
  }
}

async function onCloseApplication() {
  flushPendingRichTextEditors(selectedWorkspace.value);

  // Give the user a chance to save their changes before exiting
  const unsavedWorkspaces = workspaces.value.filter(
    (x) => x.hasUnsavedChanges,
  ) as Workspace[];

  for (const workspace of unsavedWorkspaces) {
    if (!(await closeWorkspace(workspace))) {
      await ipcService.cancelExit();
      return false;
    }
  }

  for (const workspace of [...workspaces.value]) {
    if (!workspace.isRecovered) {
      await discardRecoverySnapshot(workspace.id);
    }
  }

  saveEditorEnvironment();
  await ipcService.exitApplication();
}

function setKlasma(element: NoteElement) {
  if (onlyTakesBottomKlasma(element.quantitativeNeume)) {
    if (element.timeNeume === TimeNeume.Klasma_Bottom) {
      updateNoteAndSave(element, { timeNeume: null });
    } else {
      updateNoteAndSave(element, {
        timeNeume: TimeNeume.Klasma_Bottom,
      });
    }
    return;
  } else if (onlyTakesTopKlasma(element.quantitativeNeume)) {
    if (element.timeNeume === TimeNeume.Klasma_Top) {
      updateNoteAndSave(element, { timeNeume: null });
    } else {
      updateNoteAndSave(element, {
        timeNeume: TimeNeume.Klasma_Top,
      });
    }
    return;
  } else if (element.timeNeume == null) {
    updateNoteAndSave(element, {
      timeNeume: TimeNeume.Klasma_Top,
    });
  } else if (element.timeNeume === TimeNeume.Klasma_Top) {
    updateNoteAndSave(element, {
      timeNeume: TimeNeume.Klasma_Bottom,
    });
  } else if (element.timeNeume === TimeNeume.Klasma_Bottom) {
    updateNoteAndSave(element, { timeNeume: null });
  }
}

function setGorgon(element: NoteElement, neumes: GorgonNeume | GorgonNeume[]) {
  let equivalent = false;

  // Force neumes to be an array if it's not
  neumes = Array.isArray(neumes) ? neumes : [neumes];

  for (const neume of neumes) {
    if (
      neume === GorgonNeume.Gorgon_Bottom &&
      onlyTakesTopGorgon(element.quantitativeNeume)
    ) {
      continue;
    }

    // If previous neume was matched, set to the next neume in the cycle
    if (equivalent) {
      updateNoteAndSave(element, { gorgonNeume: neume });
      return;
    }

    equivalent = element.gorgonNeume === neume;
  }

  // We've cycled through all the neumes.
  // If we got to the end of the cycle, remove all
  // gorgon neumes. Otherwise set gorgon to the first neume
  // in the cycle.
  if (equivalent) {
    updateNoteAndSave(element, { gorgonNeume: null });
  } else {
    updateNoteAndSave(element, { gorgonNeume: neumes[0] });
  }
}

function setSecondaryGorgon(element: NoteElement, neume: GorgonNeume) {
  if (element.secondaryGorgonNeume === neume) {
    updateNoteAndSave(element, { secondaryGorgonNeume: null });
  } else {
    updateNoteAndSave(element, { secondaryGorgonNeume: neume });
  }
}

function getNextFthora(
  current: Fthora | null,
  variations: Fthora[],
): Fthora | null {
  const currentIndex = current == null ? -1 : variations.indexOf(current);

  return currentIndex === -1
    ? variations[0]
    : (variations[currentIndex + 1] ?? null);
}

function setFthoraNote(element: NoteElement, neumes: Fthora[]) {
  updateNoteFthora(element, getNextFthora(element.fthora, neumes));
}

function setSecondaryFthora(element: NoteElement, neume: Fthora) {
  if (element.secondaryFthora === neume) {
    updateNoteFthoraSecondary(element, null);
  } else {
    updateNoteFthoraSecondary(element, neume);
  }
}

function setTertiaryFthora(element: NoteElement, neume: Fthora) {
  if (element.tertiaryFthora === neume) {
    updateNoteFthoraTertiary(element, null);
  } else {
    updateNoteFthoraTertiary(element, neume);
  }
}

function setFthoraMartyria(element: MartyriaElement, neumes: Fthora[]) {
  if (
    toolbarInnerNeume.value === NeumeSelection.Secondary &&
    element.alignRight &&
    element.quantitativeNeume != null
  ) {
    updateMartyriaQuantitativeNeumeFthora(
      element,
      getNextFthora(element.quantitativeNeumeFthora, neumes),
    );
    return;
  }

  const neume = neumes[0];

  if (element.fthora === neume) {
    updateMartyriaFthora(element, null);
  } else {
    updateMartyriaFthora(element, neume);
  }
}

function setMartyriaTempoLeft(element: MartyriaElement, neume: TempoSign) {
  if (element.tempoLeft === neume) {
    updateMartyriaTempoLeft(element, null);
  } else {
    updateMartyriaTempoLeft(element, neume);
  }
}

function setMartyriaTempo(element: MartyriaElement, neume: TempoSign) {
  if (element.tempo === neume) {
    updateMartyriaTempo(element, null);
  } else {
    updateMartyriaTempo(element, neume);
  }
}

function setMartyriaTempoRight(element: MartyriaElement, neume: TempoSign) {
  if (element.tempoRight === neume) {
    updateMartyriaTempoRight(element, null);
  } else {
    updateMartyriaTempoRight(element, neume);
  }
}

function setModeKeyTempo(element: ModeKeyElement, neume: TempoSign) {
  if (element.tempo === neume) {
    updateModeKeyTempo(element, null);
  } else {
    updateModeKeyTempo(element, neume);
  }
}

function setMartyriaQuantitativeNeume(
  element: MartyriaElement,
  neume: QuantitativeNeume,
) {
  if (element.quantitativeNeume === neume) {
    toolbarInnerNeume.value = NeumeSelection.Primary;
    updateMartyria(element, {
      quantitativeNeume: null,
      quantitativeNeumeFthora: null,
      quantitativeNeumeChromaticFthoraNote: null,
      quantitativeNeumeFthoraCarry: null,
    });
  } else {
    updateMartyria(element, { quantitativeNeume: neume });
  }
}

function setAccidental(element: NoteElement, neume: Accidental) {
  if (element.accidental != null && element.accidental === neume) {
    updateNoteAndSave(element, { accidental: null });
  } else {
    updateNoteAndSave(element, { accidental: neume });
  }
}

function setSecondaryAccidental(element: NoteElement, neume: Accidental) {
  if (
    element.secondaryAccidental != null &&
    element.secondaryAccidental === neume
  ) {
    updateNoteAndSave(element, { secondaryAccidental: null });
  } else {
    updateNoteAndSave(element, { secondaryAccidental: neume });
  }
}

function setTertiaryAccidental(element: NoteElement, neume: Accidental) {
  if (
    element.tertiaryAccidental != null &&
    element.tertiaryAccidental === neume
  ) {
    updateNoteAndSave(element, { tertiaryAccidental: null });
  } else {
    updateNoteAndSave(element, { tertiaryAccidental: neume });
  }
}

function setTimeNeume(element: NoteElement, neume: TimeNeume) {
  if (element.timeNeume === neume) {
    updateNoteAndSave(element, { timeNeume: null });
  } else {
    updateNoteAndSave(element, { timeNeume: neume });
  }
}

function setMeasureNumber(element: NoteElement, neume: MeasureNumber) {
  if (neume === element.measureNumber) {
    updateNoteAndSave(element, { measureNumber: null });
  } else {
    updateNoteAndSave(element, { measureNumber: neume });
  }
}

function setMeasureBarNote(element: NoteElement, neume: MeasureBar) {
  // Cycle through
  // Left
  // Right
  // Both Sides
  // None
  const normalizedMeasureBar = element.measureBarLeft?.endsWith('Above')
    ? measureBarAboveToLeft.get(element.measureBarLeft)
    : element.measureBarLeft;
  if (neume === normalizedMeasureBar && neume === element.measureBarRight) {
    updateNoteAndSave(element, {
      measureBarLeft: null,
      measureBarRight: null,
    });
  } else if (neume === normalizedMeasureBar) {
    updateNoteAndSave(element, {
      measureBarLeft: null,
      measureBarRight: neume,
    });
  } else if (neume === element.measureBarRight) {
    updateNoteAndSave(element, {
      measureBarLeft: neume,
      measureBarRight: neume,
    });
  } else {
    updateNoteAndSave(element, {
      measureBarLeft: neume,
      measureBarRight: null,
    });
  }
}

function setMeasureBarMartyria(element: MartyriaElement, neume: MeasureBar) {
  // Cycle through
  // Left
  // Right
  // Both Sides
  // None
  const normalizedMeasureBar = element.measureBarLeft?.endsWith('Above')
    ? measureBarAboveToLeft.get(element.measureBarLeft)
    : element.measureBarLeft;
  if (neume === normalizedMeasureBar && neume === element.measureBarRight) {
    updateMartyria(element, {
      measureBarLeft: null,
      measureBarRight: null,
    });
  } else if (neume === normalizedMeasureBar) {
    updateMartyria(element, {
      measureBarLeft: null,
      measureBarRight: neume,
    });
  } else if (neume === element.measureBarRight) {
    updateMartyria(element, {
      measureBarLeft: neume,
      measureBarRight: neume,
    });
  } else {
    updateMartyria(element, {
      measureBarLeft: neume,
      measureBarRight: null,
    });
  }
}

function setIson(element: NoteElement, neume: Ison) {
  if (neume === element.ison) {
    updateNoteAndSave(element, { ison: null });
  } else {
    updateNoteAndSave(element, { ison: neume });
  }
}

function setVocalExpression(element: NoteElement, neume: VocalExpressionNeume) {
  if (
    element.vocalExpressionNeume != null &&
    areVocalExpressionsEquivalent(neume, element.vocalExpressionNeume)
  ) {
    updateNoteExpression(element, null);
  } else {
    updateNoteExpression(element, neume);
  }
}

function setTie(element: NoteElement, neumes: Tie[]) {
  let equivalent = false;

  for (const neume of neumes) {
    // If previous neume was matched, set to the next neume in the cycle
    if (equivalent) {
      updateNoteAndSave(element, { tie: neume });
      return;
    }

    equivalent = element.tie === neume;
  }

  // We've cycled through all the neumes.
  // If we got to the end of the cycle, remove all
  // fthora neumes. Otherwise set fthora to the first neume
  // in the cycle.
  if (equivalent) {
    updateNoteAndSave(element, { tie: null });
  } else {
    updateNoteAndSave(element, { tie: neumes[0] });
  }
}

function addScoreElement(
  element: ScoreElement,
  insertAtIndex?: number,
  collection?: ScoreElement[],
) {
  commandService.value.execute(
    scoreElementCommandFactory.create('add-to-collection', {
      elements: [element],
      collection: collection ?? activeElements.value,
      insertAtIndex,
    }),
  );

  refreshStaffLyrics();
}

function replaceScoreElement(element: ScoreElement, replaceAtIndex: number) {
  const previousElement = activeElements.value[replaceAtIndex];
  const commands: Command[] = [];
  if (
    previousElement instanceof FootnoteAnchorElement &&
    element instanceof FootnoteAnchorElement
  ) {
    transferFootnoteReference(previousElement, element);
  } else {
    commands.push(...footnoteRemovalCommands(score.value, [previousElement]));
  }
  commands.push(
    scoreElementCommandFactory.create('replace-element-in-collection', {
      element,
      collection: activeElements.value,
      replaceAtIndex,
    }),
  );
  commandService.value.executeAsBatch(commands);
  if (selectedElement.value === previousElement) {
    selectedElement.value = element;
  }
  refreshStaffLyrics();
}

function removalCommands(
  removed: ScoreElement[],
  collection: ScoreElement[] = activeElements.value,
): Command[] {
  return [
    ...footnoteRemovalCommands(score.value, removed),
    ...removed.map((element) =>
      scoreElementCommandFactory.create('remove-from-collection', {
        element,
        collection,
      }),
    ),
  ];
}

function removeScoreElement(
  element: ScoreElement,
  collection?: ScoreElement[],
) {
  commandService.value.executeAsBatch(removalCommands([element], collection));
  refreshStaffLyrics();
}

function updatePageVisibility(page: Page, isVisible: boolean) {
  page.isVisible = isVisible;
}

function updateNoteAndSave(
  element: NoteElement,
  newValues: Partial<NoteElement>,
) {
  updateNote(element, newValues);
  save();
}

function updateNote(element: NoteElement, newValues: Partial<NoteElement>) {
  commandService.value.execute(
    noteElementCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  // Force the element to update so that the neume toolbar updates
  element.keyHelper++;

  // If we change certain fields, we need to refresh the staff lyrics
  if (
    newValues.quantitativeNeume !== undefined ||
    newValues.tie !== undefined ||
    newValues.acceptsLyrics !== undefined
  ) {
    refreshStaffLyrics();
  }
}

function updateNoteFthora(element: NoteElement, fthora: Fthora | null) {
  updateNote(element, getFthoraChange('fthora', fthora));
  save();
}

function updateNoteFthoraSecondary(
  element: NoteElement,
  secondaryFthora: Fthora | null,
) {
  updateNote(element, getFthoraChange('secondaryFthora', secondaryFthora));
  save();
}

function updateNoteFthoraTertiary(
  element: NoteElement,
  tertiaryFthora: Fthora | null,
) {
  updateNote(element, getFthoraChange('tertiaryFthora', tertiaryFthora));
  save();
}

function updateNoteExpression(
  element: NoteElement,
  vocalExpressionNeume: VocalExpressionNeume | null,
) {
  // Replace the psifiston with a slanted psifiston if the previous neume
  // contains a long heteron
  if (vocalExpressionNeume === VocalExpressionNeume.Psifiston) {
    const index = getElementIndex(element);

    if (index > 0) {
      const previousElement = activeElements.value[index - 1];

      if (previousElement.elementType === ElementType.Note) {
        const previousNote = previousElement as NoteElement;

        if (
          previousNote.vocalExpressionNeume ===
          VocalExpressionNeume.HeteronConnectingLong
        ) {
          vocalExpressionNeume = VocalExpressionNeume.PsifistonSlanted;
        }
      }
    }
  }

  updateNote(element, { vocalExpressionNeume });
  save();
}

function assignAcceptsLyricsFromCurrentLyrics() {
  const commands: Command[] = [];

  lyricService.assignAcceptsLyricsFromCurrentLyrics(
    activeElements.value,
    score.value.pageSetup.disableGreekMelismata,
    (note, acceptsLyrics) => {
      commands.push(
        noteElementCommandFactory.create('update-properties', {
          target: note,
          newValues: {
            acceptsLyrics,
          },
        }),
      );
    },
  );

  if (commands.length > 0) {
    commandService.value.executeAsBatch(commands);
    refreshStaffLyrics();
    save();
  }
}

function updateLyrics(
  element: NoteElement,
  lyrics: string,
  clearMelisma: boolean = false,
) {
  const staff = staffForElement(element);
  if (staff === undefined) {
    return;
  }
  const newValues = lyricService.getLyricUpdateValues(
    element,
    lyrics,
    staff.elements,
    rtl.value,
    (note, lyrics) => getLyricsComponentForElement(note)?.setInnerText(lyrics),
    clearMelisma,
  );

  if (newValues != null) {
    commandService.value.execute(
      noteElementCommandFactory.create('update-properties', {
        target: element,
        newValues,
      }),
    );
    if (staff.lyrics.locked) {
      assignLyrics(selectedWorkspace.value, staff);
    } else {
      extractStaffLyrics(selectedWorkspace.value, staff);
    }
    saveCommittedLyrics();
  }
}

function initializeStaffLyricsPane() {
  flushLyricsAssignment(selectedWorkspace.value);

  // Locked text can include syllables that do not yet fit on the staff.
  // Display it as saved without reassigning lyrics just to open the pane.
  if (!lyricsLocked.value) {
    extractStaffLyrics(selectedWorkspace.value);
  }
}

function refreshStaffLyrics() {
  flushLyricsAssignment(selectedWorkspace.value);

  if (lyricsLocked.value) {
    assignLyrics();
  } else if (isLyricsManagerOpen.value) {
    extractStaffLyrics(selectedWorkspace.value);
  }
}

function refreshLyricsAfterHistoryReplay() {
  const workspace = selectedWorkspace.value;

  // History can edit any staff regardless of the current selection.
  for (const staff of workspace.score.staves) {
    if (staff.lyrics.locked) {
      assignLyrics(workspace, staff, false);
    }
  }

  if (!lyricsLocked.value && isLyricsManagerOpen.value) {
    extractStaffLyrics(workspace);
  }
}

function updateAnnotation(
  element: AnnotationElement,
  newValues: Partial<AnnotationElement>,
) {
  const annotationContext = getAnnotationContext(element);

  // Unmounting after removal can flush an editor update. It must not create
  // a command for a detached element or replace the history's redo entries.
  if (annotationContext == null) {
    return;
  }

  if (
    newValues.text != null &&
    !hasMeaningfulRichTextHtmlContent(newValues.text)
  ) {
    removeAnnotation(annotationContext.parent, element);

    return;
  }

  if (newValues.text == null && annotationContext.component != null) {
    const currentText = annotationContext.component.getCurrentText();

    if (!hasMeaningfulRichTextHtmlContent(currentText)) {
      removeAnnotation(annotationContext.parent, element);
      return;
    }

    if (element.text !== currentText) {
      newValues = {
        ...newValues,
        text: currentText,
      };
    }
  }

  commandService.value.execute(
    annotationCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function removeAnnotation(
  note: NoteElement,
  annotation: AnnotationElement,
  noHistory: boolean = false,
) {
  commandService.value.execute(
    annotationCommandFactory.create('remove-from-collection', {
      element: annotation,
      collection: note.annotations,
    }),
    noHistory,
  );

  selectedWorkspace.value.selectedAnnotationElement = null;

  save();
}

function updateAlternateLine(
  element: AlternateLineElement,
  newValues: Partial<AlternateLineElement>,
) {
  commandService.value.execute(
    alternateLineCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function removeAlternateLine(
  note: NoteElement,
  annotation: AlternateLineElement,
  noHistory: boolean = false,
) {
  commandService.value.execute(
    alternateLineCommandFactory.create('remove-from-collection', {
      element: annotation,
      collection: note.alternateLines,
    }),
    noHistory,
  );

  selectedWorkspace.value.selectedAlternateLineElement = null;

  save();
}

function updateRichTextBox(
  element: RichTextBoxElement,
  newValues: Partial<RichTextBoxElement>,
) {
  // Removed boxes can emit a final content update while their editors unmount.
  if (
    !allElements.value.includes(element) &&
    !score.value.headersAndFooters.includes(element)
  ) {
    return;
  }

  newValues = {
    ...getPendingRichTextBoxUpdates(element),
    ...newValues,
  };

  if (settleFootnoteReferences.value) {
    delete newValues.height;
    if (Object.keys(newValues).length === 0) {
      return;
    }
  }

  newValues = takeReflowHeight(element, newValues);
  if (Object.keys(newValues).length === 0) {
    return;
  }

  // Measured height is a cache, not a content edit or undo step.
  if (Object.keys(newValues).length === 1 && newValues.height !== undefined) {
    element.height = newValues.height;
    save();
    return;
  }

  commitRichTextFootnotes(element, newValues);

  const modeChangeProp: keyof RichTextBoxElement = 'modeChange';

  if (modeChangeProp in newValues) {
    refreshStaffLyrics();
  }

  save();
}

function getPendingRichTextBoxUpdates(element: RichTextBoxElement) {
  const updates: Partial<RichTextBoxElement> = {};

  for (const component of getRichTextBoxComponentRefs(element)) {
    Object.assign(updates, component.getPendingUpdates() ?? {});
  }

  return updates;
}

/**
 * Low-level flush primitive: sync the live editors' content into the model for
 * the selected workspace. Prefer the gates that wrap it --
 * `prepareWorkspaceForSerialization` (serialize/export) and
 * `flushAndCloneForClipboard` (copy/cut). Only the selected workspace has live
 * editors; a non-selected one was already flushed when it was switched away.
 */
function flushPendingRichTextEditors(workspace: Workspace) {
  if (workspace !== selectedWorkspace.value) {
    return;
  }

  flushPendingRichTextBoxEditor();
  flushPendingAnnotationEditor();
}

function flushPendingRichTextBoxEditor() {
  const element = selectedRichTextBoxElement.value;

  if (element == null) {
    return;
  }

  const updates = getPendingRichTextBoxUpdates(element);

  if (Object.keys(updates).length > 0) {
    updateRichTextBox(element, updates);
  }
}

function flushPendingAnnotationEditor() {
  const annotation = selectedWorkspace.value.selectedAnnotationElement;

  if (annotation == null) {
    return;
  }

  const component = getAnnotationComponentRef(annotation);

  if (component == null) {
    return;
  }

  const updates = component.getPendingUpdates();
  const currentText = updates.text ?? component.getCurrentText();

  if (!hasMeaningfulRichTextHtmlContent(currentText)) {
    updateAnnotation(annotation, { text: currentText });
    return;
  }

  if (Object.keys(updates).length > 0) {
    updateAnnotation(annotation, updates);
  }
}

function updateRichTextBoxHeight(element: RichTextBoxElement, height: number) {
  if (settleFootnoteReferences.value) {
    return;
  }
  if (reflowActive.value) {
    richTextBoxCalculationCount.value++;
    updateReflowHeight(element, height);
    return;
  }
  // The height could be updated by many rich text box elements at once
  // (e.g. if PageSetup changes) so we debounce the save.
  element.height = height;
  richTextBoxCalculationCount.value++;
  saveDebounced();
}

function updateTextBox(
  element: TextBoxElement,
  newValues: Partial<TextBoxElement>,
) {
  newValues = takeReflowHeight(element, newValues);
  if (Object.keys(newValues).length === 0) {
    return;
  }

  // Measured height is a cache, not a content edit or undo step.
  if (Object.keys(newValues).length === 1 && newValues.height !== undefined) {
    if (settleFootnoteReferences.value) {
      return;
    }
    element.height = newValues.height;
    save();
    return;
  }

  commandService.value.execute(
    textBoxCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function resumeLayoutAfterTextBlur() {
  if (liveLayout.waitingForBlur) {
    liveLayout.refresh(selectedWorkspace.value);
  }
}

function updateTextBoxHeight(element: TextBoxElement, height: number) {
  if (settleFootnoteReferences.value) {
    return;
  }
  if (reflowActive.value) {
    textBoxCalculationCount.value++;
    updateReflowHeight(element, height);
    return;
  }
  // The height could be updated by many text box elements at once
  // (e.g. if PageSetup changes) so we debounce the save.
  element.height = height;
  textBoxCalculationCount.value++;
  saveDebounced();
}

const {
  compiled: compiledRuleset,
  missing: missingRuleset,
  playbackRules,
  loading: rulesetLoading,
  invalidate: invalidateRuleset,
} = useRuleset(
  () => score.value,
  (id) =>
    (workspaces.value.find((w) => w.libraryId === id) as Workspace | undefined)
      ?.score,
);

function selectRuleset(interpretationFileId: string | null | undefined) {
  if (audioService.state !== AudioState.Stopped) {
    stopAudio();
  }
  commandService.value.execute(
    scoreCommandFactory.create('update-properties', {
      target: score.value,
      newValues: { interpretationFileId },
    }),
  );
  save();
}

async function editRuleset(id: string) {
  try {
    const file = await getLibraryDocument(id);
    if (!file?.isRuleset) {
      throw new Error(
        t(($) => $.toolbar.interpretation.missing, { ns: 'toolbar' }),
      );
    }
    onLibraryOpen({ id, name: file.name, data: await readLibraryDocument(id) });
    phoneTab.value = 'score';
  } catch (error) {
    showOpenFailedToast(error);
  }
}

function createLinkedRuleset(copyActive: boolean) {
  void onLibraryNew(
    {
      folderId: null,
      rulesetName: t(($) => $.toolbar.interpretation.file, { ns: 'toolbar' }),
    },
    selectedWorkspace.value,
    copyActive,
  );
}

const ruleAction = computed(() =>
  score.value.isRuleset && isMainStaff.value
    ? ruleActionAt(activeElements.value, selectedElementIndex.value)
    : null,
);

function insertRuleSeparator() {
  if (ruleAction.value !== 'equals') {
    return;
  }
  const separator = ruleSeparator();
  addScoreElement(separator, selectedElementIndex.value + 1);
  selectedElement.value = separator;
  save();
}

function endRule() {
  if (!isMainStaff.value || !(selectedElement.value instanceof NoteElement)) {
    return;
  }
  if (!selectedElement.value.lineBreak && !selectedElement.value.pageBreak) {
    toggleLineBreak(null);
  }
  selectedElement.value = activeElements.value[selectedElementIndex.value + 1];
}

function updateInterpretationRules(rules: InterpretationRule[]) {
  score.value.interpretationRules = rules;
  selectedWorkspace.value.hasUnsavedChanges = true;
  save();
}

function updateModeKey(
  element: ModeKeyElement,
  newValues: Partial<ModeKeyElement>,
) {
  commandService.value.execute(
    modeKeyCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function updateModeKeyTempo(element: ModeKeyElement, tempo: TempoSign | null) {
  let bpm = element.bpm;

  if (tempo != null) {
    bpm =
      editorPreferences.value.getDefaultTempo(tempo) ??
      TempoElement.getDefaultBpm(tempo);
  }

  updateModeKey(element, { tempo, bpm });
}

function updateModeKeyFromTemplate(
  element: ModeKeyElement,
  template: ModeKeyElement,
) {
  const {
    templateId,
    mode,
    scale,
    scaleNote,
    fthora,
    martyria,
    fthoraAboveNote,
    fthoraAboveNote2,
    fthoraAboveQuantitativeNeumeRight,
    note,
    note2,
    quantitativeNeumeAboveNote,
    quantitativeNeumeAboveNote2,
    quantitativeNeumeRight,
  } = template;

  const newValues = {
    templateId,
    mode,
    scale,
    scaleNote,
    fthora,
    martyria,
    fthoraAboveNote,
    fthoraAboveNote2,
    fthoraAboveQuantitativeNeumeRight,
    note,
    note2,
    quantitativeNeumeAboveNote,
    quantitativeNeumeAboveNote2,
    quantitativeNeumeRight,
  };

  updateModeKey(element, newValues);

  save();
}

function updateMartyria(
  element: MartyriaElement,
  newValues: Partial<MartyriaElement>,
) {
  const values =
    newValues.alignRight === undefined
      ? newValues
      : {
          ...newValues,
          ...getMartyriaAlignmentChange(
            element.alignRight,
            newValues.alignRight,
          ),
        };

  commandService.value.execute(
    martyriaCommandFactory.create('update-properties', {
      target: element,
      newValues: values,
    }),
  );

  save();
}

function updateMartyriaFthora(element: MartyriaElement, fthora: Fthora | null) {
  updateMartyria(element, getFthoraChange('fthora', fthora));
}

function updateMartyriaQuantitativeNeumeFthora(
  element: MartyriaElement,
  quantitativeNeumeFthora: Fthora | null,
) {
  updateMartyria(
    element,
    getFthoraChange('quantitativeNeumeFthora', quantitativeNeumeFthora),
  );
}

function updateMartyriaTempoLeft(
  element: MartyriaElement,
  tempoLeft: TempoSign | null,
) {
  let bpm = element.bpm;

  if (tempoLeft != null) {
    bpm =
      editorPreferences.value.getDefaultTempo(tempoLeft) ??
      TempoElement.getDefaultBpm(tempoLeft);
  }

  updateMartyria(element, {
    tempoLeft,
    bpm,
    tempo: null,
    tempoRight: null,
  });
}

function updateMartyriaTempo(
  element: MartyriaElement,
  tempo: TempoSign | null,
) {
  let bpm = element.bpm;

  if (tempo != null) {
    bpm =
      editorPreferences.value.getDefaultTempo(tempo) ??
      TempoElement.getDefaultBpm(tempo);
  }

  updateMartyria(element, {
    tempo,
    bpm,
    tempoLeft: null,
    tempoRight: null,
  });
}

function updateMartyriaTempoRight(
  element: MartyriaElement,
  tempoRight: TempoSign | null,
) {
  let bpm = element.bpm;

  if (tempoRight != null) {
    bpm =
      editorPreferences.value.getDefaultTempo(tempoRight) ??
      TempoElement.getDefaultBpm(tempoRight);
  }

  updateMartyria(element, {
    tempoRight,
    bpm,
    tempoLeft: null,
    tempo: null,
  });
}

function updateTempo(element: TempoElement, newValues: Partial<TempoElement>) {
  commandService.value.execute(
    tempoCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function updateDropCap(
  element: DropCapElement,
  newValues: Partial<DropCapElement>,
) {
  commandService.value.execute(
    dropCapCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function updateDropCapContent(element: DropCapElement, content: string) {
  if (element.content === content) {
    resumeLayoutAfterTextBlur();
    return;
  }

  // Replace newlines. This should only happen if the user pastes
  // text containing new lines.
  const sanitizedContent = content.replace(/(?:\r\n|\r|\n)/g, ' ');
  if (sanitizedContent !== content) {
    content = sanitizedContent;

    // Force the lyrics to re-render
    element.keyHelper++;
  }

  if (content === '') {
    const index = activeElements.value.indexOf(element);

    if (index > -1) {
      if (selectedElement.value === element) {
        selectedElement.value = null;
      }

      removeScoreElement(element);
    }
  } else if (element.content !== content) {
    commandService.value.execute(
      dropCapCommandFactory.create('update-properties', {
        target: element,
        newValues: { content },
      }),
    );

    refreshStaffLyrics();
  }

  save();
}

function updateImageBox(
  element: ImageBoxElement,
  newValues: Partial<ImageBoxElement>,
) {
  commandService.value.execute(
    imageBoxCommandFactory.create('update-properties', {
      target: element,
      newValues: newValues,
    }),
  );

  save();
}

function deleteSelectedElement() {
  if (
    selectedWorkspace.value.selectedAnnotationElement != null &&
    selectedElement.value?.elementType === ElementType.Note
  ) {
    removeAnnotation(
      selectedElement.value as NoteElement,
      selectedWorkspace.value.selectedAnnotationElement,
    );

    return;
  }

  if (
    selectedWorkspace.value.selectedAlternateLineElement != null &&
    selectedElement.value?.elementType === ElementType.Note
  ) {
    removeAlternateLine(
      selectedElement.value as NoteElement,
      selectedWorkspace.value.selectedAlternateLineElement,
    );

    return;
  }

  if (selectedElement.value != null && !isLastElement(selectedElement.value)) {
    const index = selectedElementIndex.value;
    const removingSeparator = ruleAction.value === 'remove';

    removeScoreElement(selectedElement.value);

    selectedElement.value =
      activeElements.value[
        removingSeparator && index > 0
          ? index - 1
          : selectedWorkspace.value.activeFootnoteId !== null &&
              activeElements.value.length > 1
            ? Math.min(index, activeElements.value.length - 2)
            : index
      ];

    save();
  } else if (selectionRange.value != null) {
    const elementsToDelete = getSelectedNonEmptyElements();

    commandService.value.executeAsBatch(removalCommands(elementsToDelete));

    refreshStaffLyrics();

    const start = Math.min(
      selectionRange.value.start,
      selectionRange.value.end,
    );

    selectedElement.value =
      activeElements.value[Math.min(start, activeElements.value.length - 1)];

    save();
  }
}

function deletePreviousElement() {
  if (selectedWorkspace.value.selectedAlternateLineElement) {
    const alternateLineElements =
      selectedWorkspace.value.selectedAlternateLineElement.elements;
    removeScoreElement(
      alternateLineElements[alternateLineElements.length - 1],
      alternateLineElements,
    );

    return;
  }

  if (
    selectedElement.value &&
    selectedElementIndex.value > 0 &&
    isNavigableElement(activeElements.value[selectedElementIndex.value - 1])
  ) {
    removeScoreElement(activeElements.value[selectedElementIndex.value - 1]);

    save();
  }
}

const resolvedAnnotationStyle = computed(() =>
  resolveParagraphStyle(
    score.value.paragraphStyles,
    BUILT_IN_PARAGRAPH_STYLE_IDS.Annotation,
  ),
);

const resolvedDefaultParagraphStyle = computed(() =>
  resolveParagraphStyle(
    score.value.paragraphStyles,
    BUILT_IN_PARAGRAPH_STYLE_IDS.DefaultText,
  ),
);

// Global stylesheet for the rich text paragraph classes. Rendered once here
// rather than per editor instance; the CSS depends only on score-level state
// and applies to every .ck-content in the document, including print.
const richTextParagraphStyleCss = computed(() =>
  buildRichTextParagraphStyleCss(score.value.paragraphStyles, '.ck-content'),
);

function getDefaultLyricsFont() {
  return resolveFontCss(resolvedDefaultLyricsStyle.value);
}

type ResizableParagraphStyleSnapshot = Map<string, ResolvedParagraphStyle>;

function getResizableParagraphStyleSnapshot(
  currentScore: Score,
): ResizableParagraphStyleSnapshot {
  const snapshot: ResizableParagraphStyleSnapshot = new Map();

  for (const style of currentScore.paragraphStyles) {
    snapshot.set(
      style.id,
      resolveParagraphStyle(currentScore.paragraphStyles, style.id),
    );
  }

  return snapshot;
}

function resizableParagraphStylesChanged(
  previous: ResizableParagraphStyleSnapshot,
  current: ResizableParagraphStyleSnapshot,
) {
  if (previous.size !== current.size) {
    return true;
  }

  for (const [styleId, previousStyle] of previous) {
    const currentStyle = current.get(styleId);

    if (currentStyle == null || !shallowEquals(previousStyle, currentStyle)) {
      return true;
    }
  }

  return false;
}

// Brackets an operation that may change paragraph styles and recalculates the
// text box heights that depend on the resolved styles when they changed.
function runWithResizableParagraphStyleRecalc(operation: () => void) {
  const previousResizableParagraphStyles = getResizableParagraphStyleSnapshot(
    score.value,
  );

  operation();

  if (
    resizableParagraphStylesChanged(
      previousResizableParagraphStyles,
      getResizableParagraphStyleSnapshot(score.value),
    )
  ) {
    recalculateRichTextBoxHeights();
    recalculateTextBoxHeights();
  }
}

function updatePageSetup(pageSetup: PageSetup) {
  const currentPageSetup = score.value.pageSetup;

  const updateCommands: Command[] = [
    pageSetupCommandFactory.create('update-properties', {
      target: currentPageSetup,
      newValues: pageSetup,
    }),
  ];

  if (pageSetup.richHeaderFooter !== currentPageSetup.richHeaderFooter) {
    pushHeaderFooterReplacementCommands(
      updateCommands,
      score.value,
      createGeneratedHeaderFooterTemplates(
        pageSetup,
        pageSetup.richHeaderFooter,
      ),
    );
  } else if (
    generatedHeaderFooterDefaultsChanged(currentPageSetup, pageSetup)
  ) {
    const oldGeneratedTemplates = createGeneratedHeaderFooterTemplates(
      currentPageSetup,
      currentPageSetup.richHeaderFooter,
    );
    const newGeneratedTemplates = createGeneratedHeaderFooterTemplates(
      pageSetup,
      pageSetup.richHeaderFooter,
    );

    for (const slot of headerFooterSlots) {
      const currentElement = getHeaderFooterSlotElement(score.value, slot);
      const oldGeneratedElement = getHeaderFooterTemplateSlotElement(
        oldGeneratedTemplates,
        slot,
      );

      if (
        currentElement != null &&
        areGeneratedHeaderFooterElementsEqual(
          currentElement,
          oldGeneratedElement,
        )
      ) {
        updateCommands.push(
          createHeaderFooterReplacementCommand(
            score.value,
            slot,
            getHeaderFooterTemplateSlotElement(newGeneratedTemplates, slot),
          ),
        );
      }
    }
  }

  commandService.value.executeAsBatch(updateCommands);

  save();
}

function updateDocumentProperties(documentProperties: DocumentProperties) {
  commandService.value.execute(
    documentPropertiesCommandFactory.create('update-properties', {
      target: score.value.documentProperties,
      newValues: documentProperties,
    }),
  );

  save();
}

function updateParagraphStyles(paragraphStyles: ParagraphStyle[]) {
  flushPendingRichTextEditors(selectedWorkspace.value);

  runWithResizableParagraphStyleRecalc(() =>
    commandService.value.executeAsBatch(
      createParagraphStyleUpdateCommands(score.value, paragraphStyles),
    ),
  );

  save();
}

function updatePageSetupUseOptionalDiatonicFthoras(
  useOptionalDiatonicFthoras: boolean,
) {
  commandService.value.execute(
    pageSetupCommandFactory.create('update-properties', {
      target: score.value.pageSetup,
      newValues: { useOptionalDiatonicFthoras },
    }),
  );

  save();
}

function createRegularHeaderFooter(
  left: string,
  center: string,
  right: string,
) {
  const textbox = new TextBoxElement();
  textbox.multipanel = true;
  textbox.contentLeft = left;
  textbox.contentCenter = center;
  textbox.contentRight = right;
  return textbox;
}

type HeaderFooterKind = 'header' | 'footer';
type HeaderFooterVariant =
  'default' | 'firstPage' | 'odd' | 'even' | 'chapterOpening';
type HeaderFooterSlot = {
  kind: HeaderFooterKind;
  variant: HeaderFooterVariant;
};
type HeaderFooterTemplateElement = TextBoxElement | RichTextBoxElement;
type HeaderFooterTemplateGroup<T> = Record<HeaderFooterVariant, T>;
type HeaderFooterTemplates<T> = Record<
  HeaderFooterKind,
  HeaderFooterTemplateGroup<T>
>;

const headerFooterVariants: HeaderFooterVariant[] = [
  'default',
  'firstPage',
  'odd',
  'even',
  'chapterOpening',
];

const headerFooterSlots: HeaderFooterSlot[] = [
  { kind: 'header', variant: 'default' },
  { kind: 'header', variant: 'firstPage' },
  { kind: 'header', variant: 'odd' },
  { kind: 'header', variant: 'even' },
  { kind: 'header', variant: 'chapterOpening' },
  { kind: 'footer', variant: 'default' },
  { kind: 'footer', variant: 'firstPage' },
  { kind: 'footer', variant: 'odd' },
  { kind: 'footer', variant: 'even' },
  { kind: 'footer', variant: 'chapterOpening' },
];

function getDefaultHeaderFooterPanels(
  pageSetup: PageSetup,
  kind: HeaderFooterKind,
  variant: HeaderFooterVariant,
) {
  if (!pageSetup.facingPages) {
    return kind === 'header'
      ? { left: '', center: '', right: '' }
      : { left: '', center: '$p', right: '' };
  }

  if (variant === 'chapterOpening') {
    return kind === 'header'
      ? { left: '', center: '', right: '' }
      : { left: '', center: '$p', right: '' };
  }

  if (kind === 'footer') {
    return { left: '', center: '', right: '' };
  }

  let isRightHandTemplatePage: boolean;

  if (variant === 'default' || variant === 'firstPage') {
    isRightHandTemplatePage = isRightHandPage(pageSetup, 1);
  } else if (!pageSetup.facingPages) {
    isRightHandTemplatePage = variant === 'odd';
  } else if (pageSetup.direction === 'rtl') {
    isRightHandTemplatePage = variant === 'even';
  } else {
    isRightHandTemplatePage = variant === 'odd';
  }

  return {
    left: isRightHandTemplatePage ? '' : '$p',
    center: isRightHandTemplatePage ? '$:section' : '$:chapter',
    right: isRightHandTemplatePage ? '$p' : '',
  };
}

function createRichHeaderFooter(
  left: string,
  center: string,
  right: string,
  paragraphStyleId: string,
) {
  const textbox = new RichTextBoxElement();
  textbox.multipanel = true;
  const className = richTextParagraphStyleClassName(paragraphStyleId);
  textbox.contentLeft = `<p class="${className}">${left}</p>`;
  textbox.contentCenter = `<p class="${className}" style="text-align:center;">${center}</p>`;
  textbox.contentRight = `<p class="${className}" style="text-align:right;">${right}</p>`;
  return textbox;
}

function createDefaultRegularHeaderFooter(
  pageSetup: PageSetup,
  kind: HeaderFooterKind,
  variant: HeaderFooterVariant,
) {
  const panel = getDefaultHeaderFooterPanels(pageSetup, kind, variant);
  const textbox = createRegularHeaderFooter(
    panel.left,
    panel.center,
    panel.right,
  );
  textbox.paragraphStyleId =
    kind === 'header'
      ? BUILT_IN_PARAGRAPH_STYLE_IDS.Header
      : BUILT_IN_PARAGRAPH_STYLE_IDS.Footer;
  return textbox;
}

function createDefaultRichHeaderFooter(
  pageSetup: PageSetup,
  kind: HeaderFooterKind,
  variant: HeaderFooterVariant,
) {
  const panel = getDefaultHeaderFooterPanels(pageSetup, kind, variant);
  const paragraphStyleId =
    kind === 'header'
      ? BUILT_IN_PARAGRAPH_STYLE_IDS.Header
      : BUILT_IN_PARAGRAPH_STYLE_IDS.Footer;
  const textbox = createRichHeaderFooter(
    panel.left,
    panel.center,
    panel.right,
    paragraphStyleId,
  );

  if (pageSetup.melkiteRtl || pageSetup.numerals === 'easternArabic') {
    setRichTextLanguage(textbox, 'ar', 'rtl');
  }

  return textbox;
}

function createDefaultHeaderFooterElement(
  pageSetup: PageSetup,
  richHeaderFooter: boolean,
  kind: HeaderFooterKind,
  variant: HeaderFooterVariant,
) {
  return richHeaderFooter
    ? createDefaultRichHeaderFooter(pageSetup, kind, variant)
    : createDefaultRegularHeaderFooter(pageSetup, kind, variant);
}

function createGeneratedHeaderFooterTemplates(
  pageSetup: PageSetup,
  richHeaderFooter: boolean,
): HeaderFooterTemplates<HeaderFooterTemplateElement> {
  return {
    header: Object.fromEntries(
      headerFooterVariants.map((variant) => [
        variant,
        createDefaultHeaderFooterElement(
          pageSetup,
          richHeaderFooter,
          'header',
          variant,
        ),
      ]),
    ) as HeaderFooterTemplateGroup<HeaderFooterTemplateElement>,
    footer: Object.fromEntries(
      headerFooterVariants.map((variant) => [
        variant,
        createDefaultHeaderFooterElement(
          pageSetup,
          richHeaderFooter,
          'footer',
          variant,
        ),
      ]),
    ) as HeaderFooterTemplateGroup<HeaderFooterTemplateElement>,
  };
}

function getHeaderFooterSlotCollection(score: Score, slot: HeaderFooterSlot) {
  return slot.kind === 'header'
    ? score.headers[slot.variant].elements
    : score.footers[slot.variant].elements;
}

function getHeaderFooterSlotElement(score: Score, slot: HeaderFooterSlot) {
  return getHeaderFooterSlotCollection(score, slot)[0] as
    HeaderFooterTemplateElement | undefined;
}

function getHeaderFooterTemplateSlotElement(
  templates: HeaderFooterTemplates<HeaderFooterTemplateElement>,
  slot: HeaderFooterSlot,
) {
  return templates[slot.kind][slot.variant];
}

function createHeaderFooterReplacementCommand(
  score: Score,
  slot: HeaderFooterSlot,
  element: HeaderFooterTemplateElement,
) {
  return scoreElementCommandFactory.create('replace-element-in-collection', {
    collection: getHeaderFooterSlotCollection(score, slot),
    element,
    replaceAtIndex: 0,
  });
}

function pushHeaderFooterReplacementCommands(
  updateCommands: Command[],
  score: Score,
  templates: HeaderFooterTemplates<HeaderFooterTemplateElement>,
) {
  for (const slot of headerFooterSlots) {
    updateCommands.push(
      createHeaderFooterReplacementCommand(
        score,
        slot,
        getHeaderFooterTemplateSlotElement(templates, slot),
      ),
    );
  }
}

function areGeneratedHeaderFooterElementsEqual(
  left: HeaderFooterTemplateElement,
  right: HeaderFooterTemplateElement,
) {
  if (left.elementType !== right.elementType) {
    return false;
  }

  return (
    left.multipanel === right.multipanel &&
    left.contentLeft === right.contentLeft &&
    left.contentCenter === right.contentCenter &&
    left.contentRight === right.contentRight
  );
}

function generatedHeaderFooterDefaultsChanged(
  previous: PageSetup,
  current: PageSetup,
) {
  return !shallowEquals(
    {
      facingPages: previous.facingPages,
      direction: previous.direction,
      headerDifferentOddEven: previous.headerDifferentOddEven,
      headerFooterDifferentChapterOpening:
        previous.headerFooterDifferentChapterOpening,
      richHeaderFooter: previous.richHeaderFooter,
    },
    {
      facingPages: current.facingPages,
      direction: current.direction,
      headerDifferentOddEven: current.headerDifferentOddEven,
      headerFooterDifferentChapterOpening:
        current.headerFooterDifferentChapterOpening,
      richHeaderFooter: current.richHeaderFooter,
    },
  );
}

function initializeDefaultHeaderFooters(score: Score) {
  const templates = createGeneratedHeaderFooterTemplates(
    score.pageSetup,
    score.pageSetup.richHeaderFooter,
  );

  for (const slot of headerFooterSlots) {
    getHeaderFooterSlotCollection(score, slot)[0] =
      getHeaderFooterTemplateSlotElement(templates, slot);
  }
}

function updateEntryMode(mode: EntryMode) {
  entryMode.value = mode;
}

// Remember the current zoom settings so newly opened documents inherit the last
// user-selected zoom command rather than whichever tab or page setup recalculated
// zoom-fit most recently.
function rememberZoomDefault() {
  if (
    editorEnvironment.value.defaultZoom === zoom.value &&
    editorEnvironment.value.defaultZoomFitMode === zoomFitMode.value
  ) {
    return;
  }

  editorEnvironment.value.defaultZoom = zoom.value;
  editorEnvironment.value.defaultZoomFitMode = zoomFitMode.value;
  saveEditorEnvironmentDebounced();
}

function rememberZoomFitModeDefault(mode: ZoomFitMode) {
  if (editorEnvironment.value.defaultZoomFitMode === mode) {
    return;
  }

  editorEnvironment.value.defaultZoomFitMode = mode;
  saveEditorEnvironmentDebounced();
}

let pendingZoomFitDefaultUpdate: {
  mode: ZoomFitMode;
  workspaceId: string;
} | null = null;

function updateZoom(newZoom: number) {
  if (newZoom < MIN_ZOOM || newZoom > MAX_ZOOM) {
    toast.error(
      t(($) => $.toast.editor.rangeOverflow, { ns: 'toast' }),
      {
        description: t(($) => $.toolbar.main.invalidZoom, {
          ns: 'toolbar',
          minZoom: formatZoomPercent(MIN_ZOOM),
          maxZoom: formatZoomPercent(MAX_ZOOM),
        }),
      },
    );
  } else {
    pendingZoomFitDefaultUpdate = null;
    zoom.value = newZoom;
    zoomFitMode.value = null;
    rememberZoomDefault();
  }
}

function zoomToNearestStep(direction: 1 | -1) {
  const zoomStepEpsilon = 0.000001;
  const zoomStep =
    direction > 0
      ? ZOOM_LEVELS.find((option) => option > zoom.value + zoomStepEpsilon)
      : [...ZOOM_LEVELS]
          .reverse()
          .find((option) => option < zoom.value - zoomStepEpsilon);

  if (zoomStep != null) {
    updateZoom(zoomStep);
    return true;
  }

  return false;
}

function updateZoomFitMode(mode: ZoomFitMode) {
  pendingZoomFitDefaultUpdate = {
    mode,
    workspaceId: selectedWorkspace.value.id,
  };
  rememberZoomFitModeDefault(mode);

  if (zoomFitMode.value === mode) {
    performZoomToFit();
    return;
  }

  zoomFitMode.value = mode;
}

function performZoomToFit() {
  const mode = zoomFitMode.value;

  if (mode == null) {
    return;
  }

  const pageBackgroundElement = pageBackgroundRef.value;

  if (pageBackgroundElement == null) {
    return;
  }

  const computedStyle = getComputedStyle(pageBackgroundElement);

  const availableWidth =
    pageBackgroundElement.clientWidth -
    parseFloat(computedStyle.paddingLeft) -
    parseFloat(computedStyle.paddingRight);
  const availableHeight =
    pageBackgroundElement.clientHeight -
    parseFloat(computedStyle.paddingTop) -
    parseFloat(computedStyle.paddingBottom);

  const pageSetup = viewScore.value.pageSetup;
  const zoomForPageWidth = availableWidth / pageSetup.pageWidth;
  const fitZoom =
    mode === 'text-width'
      ? availableWidth / pageSetup.innerPageWidth
      : mode === 'whole-page'
        ? Math.min(zoomForPageWidth, availableHeight / pageSetup.pageHeight)
        : zoomForPageWidth;

  if (!Number.isFinite(fitZoom) || fitZoom <= 0) {
    return;
  }

  const newZoom = clamp(fitZoom, MIN_ZOOM, MAX_ZOOM);
  zoom.value = newZoom;
  alignZoomFitScroll(mode, newZoom);

  if (
    pendingZoomFitDefaultUpdate?.workspaceId === selectedWorkspace.value.id &&
    pendingZoomFitDefaultUpdate.mode === mode
  ) {
    pendingZoomFitDefaultUpdate = null;
    rememberZoomDefault();
  }
}

function getCurrentPhysicalPageNumber() {
  if (filteredPages.value.length === 0) {
    return 1;
  }

  const pageIndex =
    clamp(currentPageNumber.value, 1, filteredPages.value.length) - 1;

  return filteredPages.value[pageIndex].physicalPageNumber;
}

function alignZoomFitScroll(mode: ZoomFitMode, zoomValue: number) {
  nextTick(() => {
    const pageBackgroundElement = pageBackgroundRef.value;

    if (pageBackgroundElement == null) {
      return;
    }

    pageBackgroundElement.scrollLeft =
      mode === 'text-width'
        ? resolvePageMargins(
            viewScore.value.pageSetup,
            getCurrentPhysicalPageNumber(),
          ).contentLeft * zoomValue
        : 0;
  });
}

const practiceUnits = computed(() =>
  getPracticeUnits(score.value.staff.elements),
);
const currentUnit = computed(() => {
  if (!isMainStaff.value) {
    return;
  }
  const cursor =
    selectionRange.value?.end ??
    selectedLyrics.value?.index ??
    selectedElementIndex.value;
  return practiceUnits.value.find(
    (unit) => unit.start <= cursor && cursor <= unit.end,
  );
});
const canPlaySelection = computed(
  () =>
    isMainStaff.value &&
    [...selectedRangeElements.value].some(
      (element) => element.elementType === ElementType.Note,
    ),
);
const interpretationSelectionSigns = computed(() => {
  const elements = selectionRange.value
    ? [...selectedRangeElements.value]
    : selectedElement.value
      ? [selectedElement.value]
      : [];
  return elements
    .filter((element) => element instanceof NoteElement)
    .map(toInterpretationSign);
});
const practiceLoop = ref(false);
watch(practiceLoop, (enabled) => audioService.setPracticeLoop(enabled));

// Phone layout: a separate interface for small touch screens. The score
// fills the screen, playback sits at the bottom, and the side panes open one
// at a time as a sheet chosen from the bottom tabs.
const [DefineContextualToolbar, ReuseContextualToolbar] =
  createReusableTemplate<{ group?: PhoneMarkGroup }>();
// A phone opens a score to sing from it. Edit adds the writing tools.
const phoneMode = ref<PhoneMode>('sing');
const phoneSinging = computed(
  () =>
    phoneLayout.value && phoneMode.value === 'sing' && !score.value.isRuleset,
);
const phoneTab = ref<PhoneTab>('score');
const phoneSignGroup = ref<PhoneSignGroup>('common');
const phoneSignQuery = ref('');
// Shows the tools of a selected element that is not a neume.
const phoneShowOtherTools = ref(false);
const phoneMenuOpen = ref(false);
const phoneShareFile = shallowRef<File | null>(null);
const phoneFullScreen = ref(false);
// True while an interpretation rule is open on the phone, so its sheet grows.
const phoneStyleEditing = ref(false);
// Dragging the handle at the top of a sheet up makes it tall, dragging it
// down shrinks and then closes it. Tapping the handle switches the height.
const phoneSheetTall = ref(false);
let sheetGripStart = 0;
let sheetGripDragged = false;
function onSheetGripDown(event: PointerEvent) {
  sheetGripStart = event.clientY;
  sheetGripDragged = false;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function onSheetGripUp(event: PointerEvent) {
  const distance = event.clientY - sheetGripStart;
  if (Math.abs(distance) < 16) {
    return;
  }
  sheetGripDragged = true;
  if (distance < 0) {
    phoneSheetTall.value = true;
  } else if (phoneSheetTall.value) {
    phoneSheetTall.value = false;
  } else {
    phoneTab.value = 'score';
  }
}
function onSheetGripClick() {
  if (!sheetGripDragged) {
    phoneSheetTall.value = !phoneSheetTall.value;
  }
  sheetGripDragged = false;
}
const phonePaneByTab: Record<PhoneTab, WorkspacePaneId | null> = {
  score: null,
  neumes: 'neume-selector',
  lyrics: 'lyrics',
  insert: 'neume-selector',
  properties: 'properties',
  rules: 'interpretation',
};
const phonePane = computed(() =>
  phoneLayout.value && !phoneSinging.value
    ? phonePaneByTab[phoneTab.value]
    : null,
);
const phoneTabTitle = computed(() => {
  switch (phoneTab.value) {
    case 'lyrics':
      return t(($) => $.toolbar.phone.lyrics, { ns: 'toolbar' });
    case 'insert':
      return t(($) => $.toolbar.phone.insert, { ns: 'toolbar' });
    case 'properties':
      return t(($) => $.menu.view.properties, { ns: 'menu' });
    case 'rules':
      return t(($) => $.menu.view.interpretation, { ns: 'menu' });
    default:
      return t(($) => $.toolbar.phone.neumes, { ns: 'toolbar' });
  }
});
const phoneDocuments = computed(() =>
  workspaces.value.map((workspace) => ({
    id: workspace.id,
    label: getFileName(workspace as Workspace),
  })),
);
const hasContextualToolbar = computed(() =>
  [
    'neume',
    'martyria',
    'mode-key',
    'lyrics',
    'text-box',
    'rich-text-box',
    'annotation',
    'drop-cap',
  ].includes(inspectorContext.value.kind),
);
const hasOtherTools = computed(
  () => hasContextualToolbar.value && inspectorContext.value.kind !== 'neume',
);
watch(hasOtherTools, (available) => {
  phoneShowOtherTools.value = available;
});

function setPhoneMode(mode: PhoneMode) {
  phoneMode.value = mode;
  phoneTab.value = 'score';
  phoneSelecting.value = false;
  if (mode === 'sing') {
    searchTextPanelIsOpen.value = false;
    blurActiveElement();
    // Only a neume can say where to play from.
    if (!(selectedElement.value instanceof NoteElement)) {
      selectedElement.value = null;
      selectedLyrics.value = null;
    }
  }
}

// In Sing, the score is read and played but not changed: a tap on a neume,
// or on the text below it, moves playback there and reaches nothing else.
function onPhoneScoreClick(event: MouseEvent) {
  if (!phoneSinging.value) {
    // Tapping the selected neume again brings its signs back.
    if (
      phoneLayout.value &&
      !phoneSelecting.value &&
      phoneTab.value === 'score' &&
      selectedElement.value !== null &&
      getPressedNeume(event) === selectedElement.value &&
      !(event.target as Element).closest('[contenteditable]')
    ) {
      phoneTab.value = 'neumes';
    }
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const element = getPressedNeume(event);
  if (element !== null) {
    pageHandlers.selectElement(element);
  }
}
function blockWhileSinging(event: Event) {
  if (phoneSinging.value) {
    event.preventDefault();
    event.stopPropagation();
  }
}

// The full screen view hides everything but the score, for a chant stand.
function setPhoneFullScreen(on: boolean) {
  phoneFullScreen.value = on;
  if (window.AndroidDocuments) {
    window.AndroidDocuments.fullScreen?.(on);
  } else if (on) {
    // Not offered on iPhones, where the app's own bars still go away.
    document.documentElement.requestFullscreen?.().catch(console.warn);
  } else if (document.fullscreenElement) {
    void document.exitFullscreen();
  }
}
useEventListener(document, 'fullscreenchange', () => {
  if (!document.fullscreenElement) {
    phoneFullScreen.value = false;
  }
});
watch([phoneLayout, () => libraryHome.visible.value], () => {
  if (phoneFullScreen.value) {
    setPhoneFullScreen(false);
  }
});
useKeepAwake(
  computed(
    () =>
      isTouchDevice() &&
      (phoneFullScreen.value || audioService.state === AudioState.Playing),
  ),
);

// Android's back button closes what is on top before it leaves the app. The
// app stays open while this event is canceled.
useEventListener(window, 'android-back', (event: Event) => {
  if (phoneFullScreen.value) {
    setPhoneFullScreen(false);
  } else if (
    // One that is closing can still be on the page while it fades.
    document.querySelector(
      ':is([role="dialog"], [role="alertdialog"], [role="menu"])[data-state="open"]',
    )
  ) {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
  } else if (libraryHome.visible.value) {
    return;
  } else if (phoneSelecting.value) {
    closePhoneSelection();
  } else if (phonePane.value !== null) {
    phoneTab.value = 'score';
  } else {
    libraryHome.show();
  }
  event.preventDefault();
});

function onPhoneMenuAction(action: PhoneMenuAction) {
  switch (action) {
    case 'import-pdf':
      pdfPicker.value?.click();
      break;
    case 'print':
      onClickPrintScore();
      break;
    case 'share-score':
      void shareScore();
      break;
    case 'share-pdf':
      void sharePdf();
      break;
    case 'share-mp3':
      void exportMedia('mp3');
      break;
    case 'share-mp4':
      void exportMedia('mp4');
      break;
    case 'full-screen':
      setPhoneFullScreen(true);
      break;
    case 'select-range':
      startPhoneSelection(
        selectedElement.value instanceof NoteElement
          ? selectedElement.value
          : null,
      );
      break;
    case 'playback-settings':
      openPlaybackSettingsDialog();
      break;
  }
}

// Hands a finished file to the user. Phones that can share it ask where it
// should go; everywhere else it is saved.
async function deliverFile(name: string, data: Blob) {
  const file = new File([data], name, { type: data.type });
  if (phoneLayout.value && canShareFile(file)) {
    phoneShareFile.value = file;
  } else {
    await downloadFile(name, file);
  }
}

function exportName() {
  return getFileName(selectedWorkspace.value, false).replace(/\.byzx?$/i, '');
}

async function shareScore() {
  try {
    prepareWorkspaceForSerialization(selectedWorkspace.value);
    const file = await createScoreFile(
      exportName(),
      JSON.stringify(SaveService.SaveScoreToJson(score.value)),
    );
    await deliverFile(file.name, file);
  } catch (error) {
    console.error(error);
    toast.error(t(($) => $.toolbar.phone.shareFailed, { ns: 'toolbar' }));
  }
}

async function sharePdf() {
  if (exportingMedia) {
    return;
  }
  exportingMedia = true;
  const id = toast.loading(
    t(($) => $.toolbar.phone.creatingPdf, { ns: 'toolbar' }),
  );
  try {
    const { exportPagesAsPdf } = await import('@/services/audio/Mp4Export');
    const pdf = await withPageLayout(() =>
      exportPagesAsPdf(
        score.value,
        pages.value.filter((page) => !page.isEmpty),
      ),
    );
    await deliverFile(exportName() + '.pdf', pdf);
  } catch (error) {
    console.error(error);
    toast.error(t(($) => $.toolbar.phone.pdfFailed, { ns: 'toolbar' }));
  } finally {
    exportingMedia = false;
    toast.dismiss(id);
  }
}

// Changes how playback sounds. Notes are timed and tuned before they play, so
// a running playback starts again from the note it had reached.
function changePlayback(change: () => void) {
  const playing = audioService.state === AudioState.Playing;
  const element = audioElement.value;
  if (audioService.state !== AudioState.Stopped) {
    stopAudio();
  }
  change();
  if (playing && element) {
    selectedElement.value = element;
    void playAudio();
  }
}

function updatePhoneTuning(tuning: Tuning) {
  changePlayback(() => {
    updatePlaybackOptions({ ...effectiveAudioOptions.value, tuning });
    saveAudioOptions();
  });
}

// Tapping an element on the score in Edit opens the sheet with its signs.
// Selections made by the app itself (opening a file, jumping to a lesson
// unit, playback) do not, so only a selection right after a tap counts.
let phoneScoreTapTime = -Infinity;
function onPhoneScorePointerDown(event: PointerEvent) {
  phoneScoreTapTime = performance.now();
  cancelPhoneLongPress();
  phonePressIsOnNeume.value = false;
  if (!phoneLayout.value || !event.isPrimary) {
    return;
  }
  const element = getPressedNeume(event);
  if (element === null) {
    return;
  }
  phonePressIsOnNeume.value = true;
  phoneLongPress = {
    x: event.clientX,
    y: event.clientY,
    timer: setTimeout(() => {
      cancelPhoneLongPress();
      startPhoneSelection(element);
    }, 450),
  };
}

// On a phone, holding a neume starts selecting a run of neumes. Tapping
// another one extends the run, and a bar offers cut, copy and paste.
const phoneSelecting = ref(false);
const phonePressIsOnNeume = ref(false);
let phoneLongPress: {
  x: number;
  y: number;
  timer: ReturnType<typeof setTimeout>;
} | null = null;

function getPressedNeume(event: MouseEvent) {
  const box =
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('.element-box')
      : null;
  const element =
    box?.dataset.scoreStaffId === '' && isMainStaff.value
      ? score.value.staff.elements[Number(box.dataset.scoreElementIndex)]
      : undefined;
  return element instanceof NoteElement ? element : null;
}

function cancelPhoneLongPress() {
  if (phoneLongPress !== null) {
    clearTimeout(phoneLongPress.timer);
    phoneLongPress = null;
  }
}

function onPhoneScorePointerMove(event: PointerEvent) {
  if (
    phoneLongPress !== null &&
    Math.hypot(
      event.clientX - phoneLongPress.x,
      event.clientY - phoneLongPress.y,
    ) > 10
  ) {
    cancelPhoneLongPress();
  }
}

function startPhoneSelection(element: ScoreElement | null) {
  phoneSelecting.value = true;
  phoneScoreTapTime = -Infinity;
  phoneTab.value = 'score';
  if (element !== null) {
    selectedElement.value = element;
  }
}

function extendPhoneSelection(element: ScoreElement) {
  if (selectedElement.value === null && selectionRange.value === null) {
    selectedElement.value = element;
  } else {
    setSelectionRange(element);
  }
}

function runPhoneSelectionAction(
  action: 'cut' | 'copy' | 'paste' | 'delete' | 'play',
) {
  // The selection the action leaves behind is not a tap on the score.
  phoneScoreTapTime = -Infinity;
  switch (action) {
    case 'cut':
      onCutScoreElements();
      break;
    case 'copy':
      onCopyScoreElements();
      break;
    case 'paste':
      // Insert after a single neume instead of writing over the next ones.
      if (selectionRange.value === null) {
        onPasteScoreElementsInsert(false);
      } else {
        onPasteScoreElements(false);
      }
      break;
    case 'delete':
      deleteSelectedElement();
      break;
    case 'play':
      playSelection();
      break;
  }
  phoneSelecting.value = false;
}

function closePhoneSelection() {
  phoneSelecting.value = false;
  selectionRange.value = null;
  selectedElement.value = null;
}

watch([selectedWorkspaceId, phoneLayout], () => {
  phoneSelecting.value = false;
});
watch(selectedElement, (element) => {
  if (
    !phoneLayout.value ||
    phoneSinging.value ||
    phoneSelecting.value ||
    element == null ||
    performance.now() - phoneScoreTapTime > 1000 ||
    audioService.state !== AudioState.Stopped ||
    phoneTab.value !== 'score'
  ) {
    return;
  }
  phoneTab.value = 'neumes';
});
// A sheet covers part of the score, so keep the selected element in view.
function revealSelectionAboveSheet() {
  requestAnimationFrame(() => {
    const container = pageBackgroundRef.value;
    const id = (selectedElement.value ?? selectedLyrics.value)?.id;
    const element =
      id == null
        ? undefined
        : container?.querySelector<HTMLElement>(`#element-${id}`);
    if (container == null || element == null) {
      return;
    }
    const view = container.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    if (box.top < view.top + 24 || box.bottom > view.bottom - 8) {
      container.scrollTop += box.top - view.top - container.clientHeight / 3;
    }
  });
}
watch(phonePane, (pane) => {
  if (pane == null) {
    phoneSheetTall.value = false;
  }
  void nextTick(revealSelectionAboveSheet);
});
// Waits for the sheet to finish changing height.
watch(phoneSheetTall, () => setTimeout(revealSelectionAboveSheet, 220));
watch(phoneTab, () => {
  phoneSignQuery.value = '';
});

function playExercise(unit: PracticeUnit | undefined = currentUnit.value) {
  if (unit) {
    void playAudio(unit);
  }
}

function pickExercise(unit: PracticeUnit) {
  if (audioService.state !== AudioState.Stopped) {
    stopAudio();
  }
  const title = score.value.staff.elements[unit.start];
  selectedElement.value = score.value.staff.elements[unit.start + 1];
  const pageIndex = title.page - 1;
  pages.value[pageIndex].isVisible = true;
  nextTick(() =>
    pagesRef.value?.[pageIndex]
      ?.querySelector('#element-' + title.id)
      ?.scrollIntoView({ block: 'start' }),
  );
  playExercise(unit);
}

function playSelection() {
  const range = getNormalizedSelectionRange();
  if (range && canPlaySelection.value) {
    void playAudio(range);
  }
}

async function preparePlayback() {
  const loading = rulesetLoading();
  if (loading) {
    const workspace = selectedWorkspace.value;
    await loading;
    if (workspace !== selectedWorkspace.value || rulesetLoading() !== loading) {
      return false;
    }
  }
  if (missingRuleset.value) {
    toast.warning(
      t(($) => $.toolbar.interpretation.missing, { ns: 'toolbar' }),
    );
  }
  return true;
}

let exportingMedia = false;
async function exportMedia(kind: 'mp3' | 'mp4') {
  if (exportingMedia) {
    return;
  }
  exportingMedia = true;
  const id = toast.loading(
    kind === 'mp3'
      ? t(($) => $.toolbar.mp3.rendering, { ns: 'toolbar' })
      : t(($) => $.toolbar.mp4.rendering, { ns: 'toolbar', percent: 0 }),
  );
  try {
    if (!(await preparePlayback())) {
      return;
    }
    const options = effectiveAudioOptions.value;
    // Always include every unit, independent of cursor, selection and loop.
    const events = playbackService.computePlaybackSequence(
      score.value.staff.elements,
      options,
      score.value.pageSetup.chrysanthineAccidentals,
      undefined,
      playbackRules(),
    );
    if (!events.some((event) => event.type !== 'rest')) {
      toast.warning(t(($) => $.toolbar.mp3.empty, { ns: 'toolbar' }));
      return;
    }
    const name = exportName();
    const mix = {
      ...options,
      samples: await loadSamples(options.instrument),
    };
    if (kind === 'mp3') {
      const { exportMp3 } = await import('@/services/audio/Mp3Export');
      const audio = await exportMp3(events, mix);
      await deliverFile(name + '.mp3', audio);
    } else {
      const { exportMp4 } = await import('@/services/audio/Mp4Export');
      let shown = 0;
      const video = await withPageLayout(() =>
        exportMp4(
          score.value,
          filteredPages.value,
          events,
          mix,
          ({ progress }) => {
            const percent = Math.round(progress * 100);
            if (percent !== shown) {
              shown = percent;
              toast.loading(
                t(($) => $.toolbar.mp4.rendering, { ns: 'toolbar', percent }),
                { id },
              );
            }
          },
        ),
      );
      await deliverFile(name + '.mp4', video);
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      kind === 'mp3'
        ? t(($) => $.toolbar.mp3.failed, { ns: 'toolbar' })
        : t(($) => $.toolbar.mp4.failed, { ns: 'toolbar' }),
      error,
      {
        fallback: t(($) => $.toast.editor.playbackStartFailed, { ns: 'toast' }),
      },
    );
  } finally {
    exportingMedia = false;
    toast.dismiss(id);
  }
}

async function playAudio(range?: ScoreElementSelectionRange) {
  try {
    if (range && audioService.state !== AudioState.Stopped) {
      stopAudio();
    }
    if (audioService.state === AudioState.Stopped) {
      if (!(await preparePlayback())) {
        return;
      }
      // Inside a lesson unit, ordinary playback ends with that unit.
      const unit = range ? undefined : currentUnit.value;
      if (unit) {
        range = practiceLoop.value
          ? unit
          : {
              start: Math.max(unit.start, selectedElementIndex.value),
              end: unit.end,
            };
      }
      playbackEvents.value = playbackService.computePlaybackSequence(
        score.value.staff.elements,
        effectiveAudioOptions.value,
        score.value.pageSetup.chrysanthineAccidentals,
        range,
        playbackRules(),
      );

      if (playbackEvents.value.length === 0) {
        return;
      }

      const startAt = range
        ? playbackEvents.value[0]
        : playbackEvents.value.find(
            (x) =>
              x.elementIndex >=
              (isMainStaff.value ? selectedElementIndex.value : 0),
          );

      const started = await audioService.play(
        playbackEvents.value,
        audioOptions,
        startAt,
        range ? practiceLoop.value : undefined,
      );
      if (!started) {
        return;
      }

      if (startAt) {
        selectedWorkspace.value.playbackTime = startAt.absoluteTime;
      }

      startPlaybackClock();
    } else {
      pauseAudio();
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.playbackFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.playbackStartFailed, {
          ns: 'toast',
        }),
      },
    );
  }
}

function stopAudio() {
  try {
    audioService.stop();

    playbackEvents.value = [];

    stopPlaybackClock();
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.stopPlaybackFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.stopPlaybackFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

function pauseAudio() {
  try {
    audioService.togglePause();

    if (audioService.state === AudioState.Paused) {
      audioElement.value = null;
      stopPlaybackClock();
    } else {
      startPlaybackClock();
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.playbackFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.playbackToggleFailed, {
          ns: 'toast',
        }),
      },
    );
  }
}

function startPlaybackClock() {
  playbackScroll.reset();
  stopPlaybackClock();

  playbackTimeInterval.value = setInterval(() => {
    selectedWorkspace.value.playbackTime += 0.1;
  }, 100);
}

function stopPlaybackClock() {
  if (playbackTimeInterval.value != null) {
    clearInterval(playbackTimeInterval.value);
  }
}

async function playTestTone() {
  try {
    const { tuning, instrument } = effectiveAudioOptions.value;
    await audioService.playTestTone(tuning.frequency, instrument);
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.testToneFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.testToneFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

function updateAudioOptionsSpeed(speed: number) {
  if (audioService.state === AudioState.Paused) {
    stopAudio();
  }

  speed = Math.max(0.1, speed);
  speed = Math.min(3, speed);
  speed = +speed.toFixed(2);

  selectedWorkspace.value.playbackBpm /= audioOptions.speed;
  selectedWorkspace.value.playbackBpm *= speed;

  audioOptions.speed = speed;

  saveAudioOptions();
}

async function updatePlaybackInstrument(instrument: PlaybackInstrument) {
  audioOptions.instrument = instrument;
  saveAudioOptions();
  try {
    await audioService.setInstrument(instrument);
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.playbackFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.playbackStartFailed, { ns: 'toast' }),
      },
    );
  }
}

function updatePlaybackMode(mode: PlaybackOptions['mode']) {
  audioOptions.mode = mode;
  audioService.setMode(mode);
  saveAudioOptions();
}

function saveAudioOptions() {
  localStorage.setItem('audioOptionsDefault', JSON.stringify(audioOptions));
}

// Follows the playing note, line by line. Scrolling by hand pauses it briefly.
const playbackScroll = new PlaybackScrollTracker();

function onAudioServiceEventPlay(event: PlaybackSequenceEvent) {
  if (audioService.state === AudioState.Playing) {
    selectedWorkspace.value.playbackTime = event.absoluteTime;
    selectedWorkspace.value.playbackBpm = event.bpm;

    audioElement.value = score.value.staff.elements[event.elementIndex];

    scrollPlayingElementIntoView({
      container: pageBackgroundRef.value,
      element: audioElement.value,
      mobile: isTouchDevice(),
      pages: pages.value,
      pageElements: pagesRef.value,
      zoom: zoom.value,
      rtl: score.value.pageSetup.melkiteRtl,
      tracker: playbackScroll,
      afterPageReveal: () => nextTick(),
    });
  }
}

function onAudioServiceStop() {
  audioElement.value = null;

  stopPlaybackClock();
}

function recalculateRichTextBoxHeights() {
  if (settleFootnoteReferences.value) {
    return;
  }
  if (richTextBoxCalculation.value) {
    richTextBoxCalculation.value = false;
  }

  nextTick(async () => {
    const expectedCount = resizableRichTextBoxElements.value.length;
    richTextBoxCalculationCount.value = 0;
    richTextBoxCalculation.value = true;

    const maxTries = 4 * 30; // 30 seconds
    let tries = 1;
    let lastCount = 0;

    // Wait until all rich text boxes have updated
    const poll = (resolve: (value: unknown) => void) => {
      if (
        richTextBoxCalculationCount.value === expectedCount ||
        tries >= maxTries ||
        richTextBoxCalculationCount.value < lastCount
      ) {
        resolve(true);
      } else {
        tries++;
        lastCount = richTextBoxCalculationCount.value;
        setTimeout(() => poll(resolve), 250);
      }
    };

    await new Promise(poll);

    richTextBoxCalculation.value = false;
    saveDebounced();
  });
}

function recalculateTextBoxHeights() {
  if (settleFootnoteReferences.value) {
    return;
  }
  if (textBoxCalculation.value) {
    textBoxCalculation.value = false;
  }

  nextTick(async () => {
    const expectedCount = resizableTextBoxElements.value.length;
    textBoxCalculationCount.value = 0;
    textBoxCalculation.value = true;

    const maxTries = 4 * 30; // 30 seconds
    let tries = 1;
    let lastCount = 0;

    // Wait until all text boxes have updated
    const poll = (resolve: (value: unknown) => void) => {
      if (
        textBoxCalculationCount.value === expectedCount ||
        tries >= maxTries ||
        textBoxCalculationCount.value < lastCount
      ) {
        resolve(true);
      } else {
        tries++;
        lastCount = textBoxCalculationCount.value;
        setTimeout(() => poll(resolve), 250);
      }
    };

    await new Promise(poll);

    textBoxCalculation.value = false;
    saveDebounced();
  });
}

function onFileMenuNewScore() {
  phoneMode.value = 'edit';
  const workspace = new Workspace();
  workspace.tempFileName = getTempFilename();
  workspace.score = createDefaultScore();

  addWorkspace(workspace);

  selectedWorkspace.value = workspace;

  selectedElement.value =
    score.value.staff.elements[score.value.staff.elements.length - 1];
  save();
}

// Library scores save themselves shortly after each change.
const librarySaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleLibrarySave(workspace: Workspace) {
  clearTimeout(librarySaveTimers.get(workspace.id));
  librarySaveTimers.set(
    workspace.id,
    setTimeout(() => {
      librarySaveTimers.delete(workspace.id);
      void saveToLibrary(workspace);
    }, 800),
  );
}

async function saveToLibrary(workspace: Workspace) {
  const libraryId = workspace.libraryId;
  if (libraryId == null) {
    return false;
  }
  if (workspace === selectedWorkspace.value) {
    flushPendingRichTextEditors(workspace);
  }
  const data = JSON.stringify(SaveService.SaveScoreToJson(workspace.score));
  if (!(await writeLibraryDocument(libraryId, data))) {
    // Deleted from the library while open: keep it as an unsaved score.
    workspace.libraryId = null;
    return false;
  }
  // Edits made while saving are saved on the next change.
  if (
    workspace.libraryId === libraryId &&
    JSON.stringify(SaveService.SaveScoreToJson(workspace.score)) === data
  ) {
    workspace.hasUnsavedChanges = false;
    if (workspace === selectedWorkspace.value) {
      persistLayoutRecovery();
    }
  }
  return true;
}

// The untouched "Untitled" score the editor starts with, which a score
// opened from the home page replaces.
function blankStartingWorkspace() {
  return workspaces.value.length === 1 &&
    workspaces.value[0].filePath == null &&
    workspaces.value[0].libraryId == null &&
    !workspaces.value[0].hasUnsavedChanges
    ? (workspaces.value[0] as Workspace)
    : null;
}

function addLibraryWorkspace(workspace: Workspace) {
  const blank = blankStartingWorkspace();
  addAndSelectWorkspace(workspace);
  if (blank != null) {
    detachWorkspace(blank);
    localStorage.removeItem(`workspace-${blank.id}`);
  }
  libraryHome.hide();
}

function onLibraryOpen(args: LibraryOpenArgs) {
  const existing = workspaces.value.find((x) => x.libraryId === args.id);
  if (existing != null) {
    selectedWorkspace.value = existing as Workspace;
    setPhoneMode('sing');
    libraryHome.hide();
    return;
  }

  try {
    const { score, repairedFootnoteReferences } =
      SaveService.LoadScoreFromJsonWithRepairs(JSON.parse(args.data));
    const workspace = new Workspace();
    workspace.libraryId = args.id;
    workspace.tempFileName = args.name;
    workspace.hasUnsavedChanges = repairedFootnoteReferences;
    workspace.score = score;
    addLibraryWorkspace(workspace);
    setPhoneMode('sing');
    selectedElement.value = score.isRuleset
      ? score.staff.elements.at(-1)!
      : null;
  } catch (error) {
    showOpenFailedToast(error);
  }
}

async function onLibraryNew(
  args: LibraryNewArgs,
  linkTo?: Workspace,
  copyActive = false,
) {
  try {
    const copyBase =
      copyActive && linkTo?.score.interpretationFileId === BASE_RULESET_ID;
    const score = copyBase
      ? loadBaseRuleset()
      : createDefaultScore(!!args.rulesetName);
    if (linkTo && copyActive && !copyBase) {
      score.staff.elements.unshift(
        ...activeRuleElements(linkTo.score.interpretationRules),
      );
    }
    const document = await createLibraryDocument(
      args.rulesetName ??
        t(($) => $.toolbar.library.untitledScore, { ns: 'toolbar' }),
      args.folderId,
      JSON.stringify(SaveService.SaveScoreToJson(score)),
      score.isRuleset,
    );
    if (linkTo && linkTo === selectedWorkspace.value) {
      selectRuleset(document.id);
    }
    phoneMode.value = 'edit';
    phoneTab.value = score.isRuleset ? 'neumes' : 'score';
    const workspace = new Workspace();
    workspace.libraryId = document.id;
    workspace.tempFileName = document.name;
    workspace.score = score;
    addLibraryWorkspace(workspace);
    selectedElement.value =
      score.staff.elements[score.staff.elements.length - 1];
    save();
  } catch (error) {
    showOpenFailedToast(error);
  }
}

function onLibraryRenamed(args: { id: string; name: string }) {
  for (const workspace of workspaces.value) {
    if (workspace.libraryId === args.id) {
      workspace.tempFileName = args.name;
    }
  }
}

function onLibraryDeleted(args: { ids: string[] }) {
  invalidateRuleset(args.ids);
  for (const workspace of workspaces.value) {
    if (workspace.libraryId != null && args.ids.includes(workspace.libraryId)) {
      workspace.libraryId = null;
      workspace.hasUnsavedChanges = true;
    }
  }
}

// Browser, Android and iOS: Save keeps the score in the home page library.
async function saveWorkspaceToLibrary(workspace: Workspace) {
  if (workspace.libraryId == null) {
    const document = await createLibraryDocument(
      workspace.filePath != null
        ? getFileNameFromPath(workspace.filePath).replace(/\.byzx?$/i, '')
        : workspace.tempFileName,
      null,
      JSON.stringify(SaveService.SaveScoreToJson(workspace.score)),
      workspace.score.isRuleset,
    );
    workspace.libraryId = document.id;
    workspace.tempFileName = document.name;
    workspace.filePath = null;
  }
  clearTimeout(librarySaveTimers.get(workspace.id));
  await saveToLibrary(workspace);
  toast.success(
    t(($) => $.toast.editor.saveSuccess, { ns: 'toast' }),
    {
      description: t(($) => $.toolbar.library.savedToLibrary, {
        ns: 'toolbar',
        name: workspace.tempFileName,
      }),
    },
  );
}

async function onFileMenuOpenScore(args: FileMenuOpenScoreArgs) {
  if (!dialogOpen.value && args.success) {
    openScore(args);
  }
}

function onFileMenuImportOcr(args: FileMenuImportOcrArgs) {
  if (!dialogOpen.value && args.success) {
    try {
      const elements = ocrImporter.import(args.data);

      const workspace = new Workspace();
      workspace.tempFileName = getTempFilename();
      workspace.score = createEditorScore();
      workspace.score.staff.elements.unshift(...elements);
      workspace.hasUnsavedChanges = true;

      addAndSelectWorkspace(workspace);

      currentFilePath.value = null;
    } catch (error) {
      console.error(error);

      showErrorToast(
        t(($) => $.toast.editor.ocrImportFailed, { ns: 'toast' }),
        error,
        {
          fallback: t(($) => $.toast.editor.unexpectedError, { ns: 'toast' }),
        },
      );
    }
  }
}

const pdfPicker = useTemplateRef<HTMLInputElement>('pdfPicker');
async function selectPdf() {
  const picker = pdfPicker.value!;
  const file = picker.files?.[0];
  picker.value = '';
  if (file) {
    try {
      await importPdf(new Uint8Array(await file.arrayBuffer()), file.name);
    } catch (error) {
      showErrorToast(
        t(($) => $.toast.editor.pdfImportFailed, { ns: 'toast' }),
        error,
        { fallback: t(($) => $.dialog.importPdf.failed, { ns: 'dialog' }) },
      );
    }
  }
}

async function onFileMenuImportPdf(args: FileMenuImportPdfArgs) {
  if (!dialogOpen.value && args.success) {
    await importPdf(args.data, args.filePath);
  }
}

async function importPdf(data: Uint8Array, filePath: string) {
  const toastId = toast.loading(
    t(($) => $.toast.editor.pdfImporting, { ns: 'toast' }),
  );

  try {
    const result = await pdfImporter.import(data);

    if (result.noteCount === 0) {
      toast.error(
        t(($) => $.toast.editor.pdfImportFailed, { ns: 'toast' }),
        {
          id: toastId,
          description: t(($) => $.toast.editor.pdfImportNoNotation, {
            ns: 'toast',
          }),
        },
      );
      return;
    }

    const workspace = new Workspace();
    workspace.tempFileName =
      getFileNameFromPath(filePath).replace(/\.pdf$/i, '') || getTempFilename();
    workspace.score = createEditorScore();
    if (result.pageSetup?.melkiteRtl != null) {
      workspace.score.pageSetup.melkiteRtl = result.pageSetup.melkiteRtl;
    }
    if (result.pageSetup?.neumeDefaultFontFamily != null) {
      workspace.score.pageSetup.neumeDefaultFontFamily =
        result.pageSetup.neumeDefaultFontFamily;
    }
    workspace.score.staff.elements.unshift(...result.elements);
    workspace.hasUnsavedChanges = true;

    addAndSelectWorkspace(workspace);

    currentFilePath.value = null;

    if (result.unknownGlyphs.length > 0) {
      console.warn('PDF import: unrecognized symbols', result.unknownGlyphs);
      toast.warning(
        t(($) => $.toast.editor.pdfImportUnknownSymbols, {
          ns: 'toast',
          count: result.unknownGlyphs.length,
        }),
        { id: toastId, description: result.unknownGlyphs.join(', ') },
      );
    } else {
      toast.success(
        t(($) => $.toast.editor.pdfImportSuccess, { ns: 'toast' }),
        { id: toastId },
      );
    }
  } catch (error) {
    console.error(error);

    showErrorToast(
      t(($) => $.toast.editor.pdfImportFailed, { ns: 'toast' }),
      error,
      {
        id: toastId,
        fallback: t(($) => $.toast.editor.unexpectedError, { ns: 'toast' }),
      },
    );
  }
}

function isPdfFile(file: File) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

/**
 * While dragging, browsers expose only the MIME type of each file. Treat a
 * file with an unknown type as a possible PDF; the name is checked on drop.
 */
function isDraggingPossiblePdf(event: DragEvent) {
  return Array.from(event.dataTransfer?.items ?? []).some(
    (item) =>
      item.kind === 'file' &&
      (item.type === 'application/pdf' || item.type === ''),
  );
}

function onWindowDragEnter(event: DragEvent) {
  if (isDraggingPossiblePdf(event) && !dialogOpen.value) {
    pdfDragDepth++;
    isDraggingPdf.value = true;
  }
}

function onWindowDragOver(event: DragEvent) {
  if (isDraggingPossiblePdf(event) && !dialogOpen.value) {
    // Allow the drop (and stop the browser from opening the file itself)
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'copy';
  }
}

function onWindowDragLeave(event: DragEvent) {
  if (isDraggingPossiblePdf(event)) {
    pdfDragDepth = Math.max(0, pdfDragDepth - 1);
    isDraggingPdf.value = pdfDragDepth > 0;
  }
}

async function onWindowDrop(event: DragEvent) {
  pdfDragDepth = 0;
  isDraggingPdf.value = false;

  const pdfs = Array.from(event.dataTransfer?.files ?? []).filter(isPdfFile);

  if (pdfs.length === 0 || dialogOpen.value) {
    return;
  }

  event.preventDefault();

  for (const file of pdfs) {
    await importPdf(new Uint8Array(await file.arrayBuffer()), file.name);
  }
}

function onFileMenuPageSetup() {
  pageSetupDialogIsOpen.value = true;
}

function onFileMenuParagraphStyles() {
  openParagraphStylesDialog();
}

function onFileMenuDocumentProperties() {
  documentPropertiesDialogIsOpen.value = true;
}

async function awaitBrowserOutputLayout(workspace: Workspace) {
  const source = toRaw(workspace);
  const score = source.score;
  if (source !== toRaw(selectedWorkspace.value)) {
    throw new Error('LAYOUT_CONFLICT');
  }
  if (settleFootnoteReferences.value) {
    invalidateLiveLayout();
    const outcome = await awaitSettledLayout(workspace);
    if (outcome !== 'settled') {
      throw new Error('LAYOUT_CONFLICT');
    }
  } else {
    await nextTick();
    if (phoneLayout.value && phoneReflow.value) {
      // The pages were just laid out again for output. Let their text boxes
      // report their height at the page's width.
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  }
  if (source !== toRaw(selectedWorkspace.value) || source.score !== score) {
    throw new Error('LAYOUT_CONFLICT');
  }
}

async function awaitBrowserPrintPages(workspace: Workspace) {
  const printScore = workspace.score;
  const revision = workspace.contentRevision;
  const isScoreCurrent = () =>
    workspace === selectedWorkspace.value &&
    printScore === workspace.score &&
    revision === workspace.contentRevision;

  await awaitBrowserOutputLayout(workspace);
  if (!settleFootnoteReferences.value) {
    return isScoreCurrent;
  }

  const deadline = Promise.withResolvers<never>();
  // A rich-text editor that fails to initialize may never report readiness.
  const timer = setTimeout(
    () => deadline.reject(new Error('PRINT_RENDER_TIMEOUT')),
    45_000,
  );
  try {
    while (isScoreCurrent()) {
      const layout = pages.value;
      const isLayoutCurrent = () =>
        isScoreCurrent() &&
        layout === pages.value &&
        (!settleFootnoteReferences.value || liveLayout.isSettled);
      if (layout.some((page) => page.footnoteOverflow)) {
        return isLayoutCurrent;
      }
      const pageContents = scorePageContents.value ?? [];
      if (pageContents.length !== filteredPages.value.length) {
        break;
      }

      // Mounting offscreen pages for print can change measured box heights.
      const interrupted = Promise.withResolvers<void>();
      const stop = watch(
        [pages, selectedWorkspace, score, () => workspace.contentRevision],
        () => interrupted.resolve(),
      );
      try {
        await Promise.race([
          Promise.all(pageContents.map((page) => page.whenReady())),
          interrupted.promise,
          deadline.promise,
        ]);
      } finally {
        stop();
      }
      if (isLayoutCurrent()) {
        return isLayoutCurrent;
      }
      if (layout === pages.value) {
        break;
      }
      await nextTick();
    }
    throw new Error('LAYOUT_CONFLICT');
  } finally {
    clearTimeout(timer);
  }
}

function showBrowserPrintWarning(
  message = t(($) => $.menu.file.printLayoutPending, { ns: 'menu' }),
) {
  const warning = browserPrintWarning.value;
  if (warning === null) {
    return;
  }
  // beforeprint cannot wait for Vue to update the DOM.
  warning.textContent = message;
  warning.hidden = false;
  window.addEventListener(
    'afterprint',
    () => {
      warning.hidden = true;
    },
    { once: true },
  );
}

async function onFileMenuPrint(browserInitiated = false) {
  if (!isBrowser.value) {
    if (nativePrintInProgress) {
      return;
    }
    nativePrintInProgress = true;
    try {
      const workspace = selectedWorkspace.value;
      prepareWorkspaceForSerialization(workspace);
      await ipcService.printWorkspace(
        workspace,
        createScoreRenderSnapshot(workspace),
      );
    } catch (error) {
      console.error(error);
    } finally {
      nativePrintInProgress = false;
    }
    return;
  }
  if (browserInitiated && browserPrintPrepared) {
    return;
  }
  if (printMode.value || isLoading.value) {
    if (browserInitiated) {
      showBrowserPrintWarning();
    }
    return;
  }
  const workspace = selectedWorkspace.value;
  let activeElement: Element | null = null;

  try {
    prepareWorkspaceForSerialization(workspace);
    printMode.value = true;
    // Keep focus outlines and blinking cursors out of the printed page.
    activeElement = blurActiveElement();

    if (browserInitiated) {
      if (settleFootnoteReferences.value && !liveLayout.isSettled) {
        showBrowserPrintWarning();
        return;
      }
    } else {
      const isLayoutCurrent = await awaitBrowserPrintPages(workspace);
      if (!isLayoutCurrent()) {
        throw new Error('LAYOUT_CONFLICT');
      }
    }
    if (pages.value.some((page) => page.footnoteOverflow)) {
      const message = t(($) => $.menu.footnotes.overflow, { ns: 'menu' });
      if (browserInitiated) {
        showBrowserPrintWarning(message);
      } else {
        toast.error(message);
      }
      return;
    }
    window.document.title = getFileName(workspace, false);
    const printed = ipcService.printWorkspace(
      workspace,
      createScoreRenderSnapshot(workspace),
    );
    if (!browserInitiated) {
      browserPrintPrepared = true;
      if (window.AndroidDocuments) {
        window.AndroidDocuments.print();
      } else {
        window.print();
      }
    }
    await printed;
  } catch (error) {
    console.error(error);
    const message = t(($) => $.toast.editor.printFailed, { ns: 'toast' });
    if (browserInitiated) {
      showBrowserPrintWarning(message);
    } else {
      toast.error(message);
    }
  } finally {
    browserPrintPrepared = false;
    printMode.value = false;
    window.document.title = windowTitle.value;

    // Re-focus the active element
    focusElement(activeElement);
  }
}

function createScoreRenderSnapshot(workspace: Workspace): ScoreRenderSnapshot {
  return {
    score: SaveService.SaveScoreToJson(workspace.score),
    filePath: workspace.filePath,
    fileName: workspace.tempFileName,
    title: getFileName(workspace, false),
    editorLanguage: ckeditorLanguage.value,
    systemFonts: fontCatalog.snapshotSystemFonts(),
    overlays: { ...pageOverlaySettings.value },
  };
}

async function onFileMenuExportAsPdf() {
  if (pdfExportInProgress) {
    return;
  }
  pdfExportInProgress = true;
  const toastId = toast.loading(
    t(($) => $.toast.export.pdfLoading, { ns: 'toast' }),
  );

  try {
    const workspace = selectedWorkspace.value;
    prepareWorkspaceForSerialization(workspace);
    const snapshot = createScoreRenderSnapshot(workspace);
    const reply = await ipcService.exportWorkspaceAsPdf(workspace, snapshot);

    showExportReplyToast(
      reply,
      t(($) => $.toast.export.pdfSuccess, { ns: 'toast' }),
      t(($) => $.toast.export.pdfFailed, { ns: 'toast' }),
      t(($) => $.toast.export.pdfFailedDescription, { ns: 'toast' }),
      toastId,
    );
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.export.pdfFailed, { ns: 'toast' }),
      error,
      {
        id: toastId,
        fallback: t(($) => $.toast.export.pdfFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  } finally {
    pdfExportInProgress = false;
  }
}

async function onFileMenuExportAsImage() {
  exportFormat.value = ExportFormat.PNG;
  exportDialogIsOpen.value = true;
}

async function exportAsPng(args: ExportAsPngSettings) {
  let reply: ExportWorkspaceAsImageReplyArgs;
  const workspace = selectedWorkspace.value;
  let snapshot: ScoreRenderSnapshot;

  try {
    prepareWorkspaceForSerialization(workspace);
    snapshot = createScoreRenderSnapshot(workspace);
    reply = await ipcService.exportWorkspaceAsImage(workspace, 'png');

    if (!reply.success) {
      if (!reply.canceled) {
        showReplyErrorToast(
          t(($) => $.toast.export.pngFailed, { ns: 'toast' }),
          reply,
          t(($) => $.toast.export.pngStartFailedDescription, {
            ns: 'toast',
          }),
        );
      }
      return;
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.export.pngFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.export.pngStartFailedDescription, {
          ns: 'toast',
        }),
      },
    );
    return;
  }

  printMode.value = isBrowser.value;
  exportInProgress.value = true;
  const toastId = toast.loading(
    t(($) => $.toast.export.pngLoading, { ns: 'toast' }),
    {
      description: t(($) => $.toast.export.pngLoadingDescription, {
        ns: 'toast',
      }),
    },
  );

  // Blur the active element so that focus outlines and
  // blinking cursors don't show up in the printed page
  const activeElement = isBrowser.value ? blurActiveElement() : null;

  try {
    let exportedPageCount = 0;
    let firstExportedPagePath = '';
    if (!isBrowser.value) {
      ({ exportedPageCount, firstExportedPagePath } =
        await ipcService.exportSnapshotAsPng({
          snapshot,
          filePath: reply.filePath,
          options: args,
        }));
    } else {
      await awaitBrowserOutputLayout(workspace);

      assertVisualExportFits(pages.value as Page[]);

      const pageElements = pagesRef.value as HTMLElement[];
      const selectedPages = pageElements
        .map((page, index) => ({ page, pageNumber: index + 1 }))
        .filter(
          ({ pageNumber }) =>
            args.pageNumbers == null || args.pageNumbers.includes(pageNumber),
        );
      if (selectedPages.length > 0) {
        const fontEmbedCSS =
          (await getFontEmbedCSS(selectedPages[0].page)) +
          fontCatalog.getExportFontFeatureValuesCss();

        for (const { page, pageNumber } of selectedPages) {
          const options = {
            fontEmbedCSS,
            pixelRatio: args.dpi / 96,
            style: { margin: '0' },
          } as any;

          if (args.transparentBackground) {
            options.style.backgroundColor = 'transparent';
          }

          const fileName = reply.filePath.replace(
            /\.png$/i,
            `-${pageNumber}.png`,
          );

          const data = (await toPng(page, options)).replace(
            /^data:image\/png;base64,/,
            '',
          );

          const pageReply = await ipcService.exportPageAsImage(fileName, data);

          if (!pageReply.success) {
            if (pageReply.skipped) {
              continue;
            }

            if (pageReply.canceled) {
              break;
            }

            throw new Error(
              pageReply.errorMessage ??
                t(($) => $.toast.export.pngFileFailedDescription, {
                  ns: 'toast',
                }),
            );
          }

          if (!firstExportedPagePath) {
            firstExportedPagePath = fileName;
          }

          exportedPageCount++;
        }
      }
    }

    if (exportedPageCount === 0) {
      toast.info(
        t(($) => $.toast.export.pngCanceled, { ns: 'toast' }),
        {
          id: toastId,
          description: t(($) => $.toast.export.pngCanceledDescription, {
            ns: 'toast',
          }),
        },
      );
      return;
    }

    if (args.openFolder && ipcService.isShowItemInFolderSupported()) {
      await ipcService.showItemInFolder(firstExportedPagePath);
    }

    toast.success(
      t(($) => $.toast.export.pngComplete, { ns: 'toast' }),
      {
        id: toastId,
        description: t(($) => $.toast.export.pngCompleteDescription, {
          ns: 'toast',
          count: exportedPageCount,
          path: firstExportedPagePath,
        }),
      },
    );
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.export.pngFailed, { ns: 'toast' }),
      error,
      {
        id: toastId,
        fallback: t(($) => $.toast.export.pngFilesFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  } finally {
    printMode.value = false;
    exportInProgress.value = false;
    closeExportDialog();
    // Re-focus the active element
    if (activeElement) {
      focusElement(activeElement);
    }
  }
}

async function onFileMenuExportAsHtml() {
  try {
    if (score.value.footnotes.length > 0) {
      throw new Error(
        t(($) => $.menu.footnotes.unsupportedExport, { ns: 'menu' }),
      );
    }
    prepareWorkspaceForSerialization(selectedWorkspace.value);

    const reply = await ipcService.exportWorkspaceAsHtml(
      selectedWorkspace.value,
      byzHtmlExporter.exportScore(score.value),
    );

    showExportReplyToast(
      reply,
      t(($) => $.toast.export.htmlSuccess, { ns: 'toast' }),
      t(($) => $.toast.export.htmlFailed, { ns: 'toast' }),
      t(($) => $.toast.export.htmlFailedDescription, { ns: 'toast' }),
    );
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.export.htmlFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.export.htmlFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

function onFileMenuExportAsMusicXml() {
  exportFormat.value = ExportFormat.MusicXml;
  exportDialogIsOpen.value = true;
}

function onFileMenuExportAsLatex() {
  exportFormat.value = ExportFormat.Latex;
  exportDialogIsOpen.value = true;
}

async function exportAsMusicXml(args: ExportAsMusicXmlSettings) {
  try {
    if (score.value.footnotes.length > 0) {
      throw new Error(
        t(($) => $.menu.footnotes.unsupportedExport, { ns: 'menu' }),
      );
    }
    prepareWorkspaceForSerialization(selectedWorkspace.value);

    const reply = await ipcService.exportWorkspaceAsMusicXml(
      selectedWorkspace.value,
      musicXmlExporter.export(score.value, args.options),
      args.compressed,
      args.openFolder && ipcService.isShowItemInFolderSupported(),
    );

    showExportReplyToast(
      reply,
      t(($) => $.toast.export.musicXmlSuccess, { ns: 'toast' }),
      t(($) => $.toast.export.musicXmlFailed, { ns: 'toast' }),
      t(($) => $.toast.export.musicXmlFailedDescription, {
        ns: 'toast',
      }),
    );

    if (reply.success || reply.canceled) {
      closeExportDialog();
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.export.musicXmlFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.export.musicXmlFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

async function exportAsLatex(args: ExportAsLatexSettings) {
  try {
    if (score.value.footnotes.length > 0) {
      throw new Error(
        t(($) => $.menu.footnotes.unsupportedExport, { ns: 'menu' }),
      );
    }
    prepareWorkspaceForSerialization(selectedWorkspace.value);

    const reply = await ipcService.exportWorkspaceAsLatex(
      selectedWorkspace.value,
      JSON.stringify(
        latexExporter.export(
          pages.value,
          score.value.pageSetup,
          score.value.paragraphStyles,
          args.options,
        ),
        null,
        2,
      ),
    );

    showExportReplyToast(
      reply,
      t(($) => $.toast.export.latexSuccess, { ns: 'toast' }),
      t(($) => $.toast.export.latexFailed, { ns: 'toast' }),
      t(($) => $.toast.export.latexFailedDescription, { ns: 'toast' }),
    );

    if (reply.success || reply.canceled) {
      closeExportDialog();
    }
  } catch (error) {
    console.error(error);
    const description =
      error instanceof LatexFontFaceResolutionError
        ? t(($) => $.toast.export.latexFontFaceUnresolvedDescription, {
            ns: 'toast',
            fontFamily: error.fontFamily,
            fontStyle: error.fontStyle,
          })
        : error;

    showErrorToast(
      t(($) => $.toast.export.latexFailed, { ns: 'toast' }),
      description,
      {
        fallback: t(($) => $.toast.export.latexFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

function blurActiveElement() {
  const activeElement = document.activeElement;

  if (activeElement instanceof HTMLElement) {
    activeElement.blur();
  }

  return activeElement;
}

function focusElement(element: Element | null) {
  if (element instanceof HTMLElement) {
    element.focus();
  }
}

function onFileMenuInsertAnnotation() {
  if (selectedElement.value?.elementType === ElementType.Note) {
    const el = new AnnotationElement();
    el.text = `<p class="${richTextParagraphStyleClassName(BUILT_IN_PARAGRAPH_STYLE_IDS.Annotation)}"></p>`;
    const fontHeight = TextMeasurementService.getFontHeight(
      getDefaultLyricsFont(),
    );
    el.x = 0;
    el.y = -fontHeight;
    commandService.value.execute(
      annotationCommandFactory.create('add-to-collection', {
        collection: (selectedElement.value as NoteElement).annotations,
        elements: [el],
      }),
      true,
    );
    selectedWorkspace.value.selectedAnnotationElement = el;
    save();
  }
}

function onFileMenuInsertAlternateLine() {
  if (selectedElement.value?.elementType === ElementType.Note) {
    const el = new AlternateLineElement();
    const fontHeight = TextMeasurementService.getFontHeight(
      getDefaultLyricsFont(),
    );
    el.x = 0;
    el.y = -fontHeight;
    commandService.value.execute(
      alternateLineCommandFactory.create('add-to-collection', {
        collection: (selectedElement.value as NoteElement).alternateLines,
        elements: [el],
      }),
      true,
    );
    selectedWorkspace.value.selectedAlternateLineElement = el;
    save();
  }
}

function contentInsertionIndex() {
  return (
    selectedElementIndex.value +
    (selectedWorkspace.value.activeFootnoteId !== null &&
    selectedElement.value !== null &&
    !isLastElement(selectedElement.value)
      ? 1
      : 0)
  );
}

function onFileMenuInsertTextBox(args?: FileMenuInsertTextboxArgs) {
  const element = new TextBoxElement();
  element.inline = args?.inline ?? false;
  element.paragraphStyleId =
    selectedWorkspace.value.activeFootnoteId !== null
      ? BUILT_IN_PARAGRAPH_STYLE_IDS.FootnoteText
      : getTextBoxParagraphStyleFallbackId(element.inline);

  addScoreElement(element, contentInsertionIndex());

  selectedElement.value = element;

  save();

  focusInsertedTextElement(element);
}

function onFileMenuInsertRichTextBox() {
  const element = new RichTextBoxElement();
  const styleId =
    selectedWorkspace.value.activeFootnoteId !== null
      ? BUILT_IN_PARAGRAPH_STYLE_IDS.FootnoteText
      : BUILT_IN_PARAGRAPH_STYLE_IDS.DefaultText;
  element.content = `<p class="${richTextParagraphStyleClassName(styleId)}"></p>`;
  if (
    score.value.pageSetup.melkiteRtl ||
    score.value.pageSetup.numerals === 'easternArabic'
  ) {
    setRichTextLanguage(element, 'ar', 'rtl');
  }

  addScoreElement(element, contentInsertionIndex());

  selectedElement.value = element;

  save();
}

function onFileMenuInsertModeKey() {
  const element = createDefaultModeKey(score.value.pageSetup);

  addScoreElement(element, contentInsertionIndex());

  selectedElement.value = element;

  openModeKeyDialog();

  save();
}

function onFileMenuInsertDropCapBefore() {
  addDropCap(false);
}

function onFileMenuInsertDropCapAfter() {
  addDropCap(true);
}

function onFileMenuInsertImage(args: FileMenuOpenImageArgs) {
  const element = new ImageBoxElement();

  element.data = args.data;
  element.imageWidth = args.imageWidth;
  element.imageHeight = args.imageHeight;

  addScoreElement(element, contentInsertionIndex());

  selectedElement.value = element;

  save();
}

function onFileMenuInsertHeader() {
  if (score.value.pageSetup.showHeader) {
    return;
  }

  updatePageSetup(
    Object.assign(new PageSetup(), score.value.pageSetup, { showHeader: true }),
  );
}

function onFileMenuInsertFooter() {
  if (score.value.pageSetup.showFooter) {
    return;
  }

  updatePageSetup(
    Object.assign(new PageSetup(), score.value.pageSetup, { showFooter: true }),
  );
}

async function onFileMenuEditCopyElementLink() {
  if (selectedElement.value?.id != null) {
    try {
      await navigator.clipboard.writeText(
        '#element-' + selectedElement.value.id.toString(),
      );
      toast.success(
        t(($) => $.toast.editor.copyElementLinkSuccess, { ns: 'toast' }),
      );
    } catch (error) {
      console.error(error);
      showErrorToast(
        t(($) => $.toast.editor.copyFailed, { ns: 'toast' }),
        error,
        {
          fallback: t(($) => $.toast.editor.clipboardWriteFailed, {
            ns: 'toast',
          }),
        },
      );
    }
  }
}

async function onFileMenuSave() {
  const workspace = selectedWorkspace.value;

  try {
    if (isBrowser.value) {
      await saveWorkspaceToLibrary(workspace as Workspace);
    } else if (workspace.filePath != null) {
      const result = await saveWorkspace(workspace);
      if (result.success) {
        toast.success(
          t(($) => $.toast.editor.saveSuccess, { ns: 'toast' }),
          {
            description: workspace.filePath,
          },
        );
      } else if (!result.canceled) {
        showReplyErrorToast(
          t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
          result,
          t(($) => $.toast.editor.saveFailedDescription, { ns: 'toast' }),
        );
      }
    } else {
      const result = await saveWorkspaceAs(workspace);
      if (result.success) {
        toast.success(
          t(($) => $.toast.editor.saveSuccess, { ns: 'toast' }),
          {
            description: result.filePath,
          },
        );
      } else if (!result.canceled) {
        showReplyErrorToast(
          t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
          result,
          t(($) => $.toast.editor.saveFailedDescription, { ns: 'toast' }),
        );
      }
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.saveFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

async function onFileMenuSaveAs() {
  const workspace = selectedWorkspace.value;

  try {
    const result = await saveWorkspaceAs(workspace);
    if (result.success) {
      toast.success(
        t(($) => $.toast.editor.saveSuccess, { ns: 'toast' }),
        {
          description: result.filePath,
        },
      );
    } else if (!result.canceled) {
      showReplyErrorToast(
        t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
        result,
        t(($) => $.toast.editor.saveFailedDescription, { ns: 'toast' }),
      );
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.saveFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.saveFailedDescription, {
          ns: 'toast',
        }),
      },
    );
  }
}

function onFileMenuUndo() {
  // Commit debounced lyrics before replay so they cannot overwrite restored notes.
  flushLyricsAssignment(selectedWorkspace.value);
  runWithResizableParagraphStyleRecalc(() => {
    const currentIndex = selectedElementIndex.value;

    commandService.value.undo();

    refreshLyricsAfterHistoryReplay();

    if (currentIndex > -1) {
      // If the selected element was removed during the undo process, choose a new one
      const clampedIndex = Math.min(
        currentIndex,
        activeElements.value.length - 1,
      );

      if (selectedElement.value !== activeElements.value[clampedIndex]) {
        selectedElement.value = activeElements.value[clampedIndex];
      }

      // Undo can affect the note display in the neume toolbar, so force a refresh here.
      selectedElement.value.keyHelper++;
    }
  });

  save();
}

function onFileMenuRedo() {
  // Commit debounced lyrics before replay so they cannot overwrite restored notes.
  flushLyricsAssignment(selectedWorkspace.value);
  runWithResizableParagraphStyleRecalc(() => {
    const currentIndex = selectedElementIndex.value;

    commandService.value.redo();

    refreshLyricsAfterHistoryReplay();

    if (currentIndex > -1) {
      // If the selected element was removed during the redo process, choose a new one
      const clampedIndex = Math.min(
        currentIndex,
        activeElements.value.length - 1,
      );

      if (selectedElement.value !== activeElements.value[clampedIndex]) {
        selectedElement.value = activeElements.value[clampedIndex];
      }

      // Redo can affect the note display in the neume toolbar, so force a refresh here.
      selectedElement.value.keyHelper++;
    }
  });

  save();
}

function onFileMenuCut() {
  if (!isTextInputFocused() && !dialogOpen.value) {
    onCutScoreElements();
  } else {
    document.execCommand('cut');
  }
}

function onFileMenuCopy() {
  if (!isTextInputFocused() && !dialogOpen.value) {
    onCopyScoreElements();
  } else {
    document.execCommand('copy');
  }
}

function onFileMenuCopyFormat() {
  if (selectedElement.value == null) {
    return;
  }

  if (selectedElement.value.elementType === ElementType.TextBox) {
    formatType.value = ElementType.TextBox;
    const format = (selectedElement.value as TextBoxElement).cloneFormat();
    const paragraphStyleId = format.paragraphStyleId;
    textBoxFormat.value = {
      format,
      paragraphStyleIds: paragraphStyleId == null ? [] : [paragraphStyleId],
      paragraphStyles:
        paragraphStyleId == null
          ? []
          : collectClipboardParagraphStylesFromStyleIds(
              [paragraphStyleId],
              score.value.paragraphStyles,
            ),
    };
  } else if (selectedElement.value.elementType === ElementType.Note) {
    formatType.value = ElementType.Note;
    const format = (selectedElement.value as NoteElement).cloneFormat();
    const lyricsParagraphStyleId = format.lyricsParagraphStyleId;
    noteFormat.value = {
      format,
      paragraphStyleIds:
        lyricsParagraphStyleId == null ? [] : [lyricsParagraphStyleId],
      paragraphStyles:
        lyricsParagraphStyleId == null
          ? []
          : collectClipboardParagraphStylesFromStyleIds(
              [lyricsParagraphStyleId],
              score.value.paragraphStyles,
            ),
    };
  }
}

async function onFileMenuCopyAsHtml() {
  prepareWorkspaceForSerialization(selectedWorkspace.value);

  let copiedElements: ScoreElement[] = [];

  const selectedScoreElements = getSelectedNonEmptyElements();

  if (selectedScoreElements.length > 0) {
    copiedElements = selectedScoreElements;
  } else if (selectedLyrics.value != null) {
    copiedElements = [selectedLyrics.value];
  }

  const html = byzHtmlExporter.exportElements(
    copiedElements,
    score.value.pageSetup,
    score.value.paragraphStyles,
    0,
    true,
  );

  try {
    await navigator.clipboard.writeText(html);
    toast.success(t(($) => $.toast.editor.copyHtmlSuccess, { ns: 'toast' }));
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.copyFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.clipboardWriteFailed, {
          ns: 'toast',
        }),
      },
    );
  }
}

async function pasteTextFromClipboard() {
  try {
    const reply = await ipcService.paste();

    if (!reply.success) {
      showReplyErrorToast(
        t(($) => $.toast.editor.pasteFailed, { ns: 'toast' }),
        reply,
        t(($) => $.toast.editor.clipboardReadFailed, { ns: 'toast' }),
      );
    }
  } catch (error) {
    console.error(error);
    showErrorToast(
      t(($) => $.toast.editor.pasteFailed, { ns: 'toast' }),
      error,
      {
        fallback: t(($) => $.toast.editor.clipboardReadFailed, {
          ns: 'toast',
        }),
      },
    );
  }
}

async function onFileMenuPaste() {
  if (!isTextInputFocused() && !dialogOpen.value) {
    onPasteScoreElements(false);
  } else {
    await pasteTextFromClipboard();
  }
}

async function onFileMenuPasteWithLyrics() {
  if (!isTextInputFocused() && !dialogOpen.value) {
    onPasteScoreElements(true);
  } else {
    await pasteTextFromClipboard();
  }
}

function onFileMenuSelectAll() {
  if (!isTextInputFocused() && !dialogOpen.value) {
    onSelectAllScoreElements();
  } else {
    document.execCommand('selectAll');
  }
}

function onFileMenuPasteFormat() {
  const normalizedRange = getNormalizedSelectionRange();

  const clipboardFormat =
    formatType.value === ElementType.TextBox
      ? textBoxFormat.value
      : formatType.value === ElementType.Note
        ? noteFormat.value
        : null;

  if (clipboardFormat?.format == null) {
    return;
  }

  const { importedParagraphStyles, styleIdRemap } =
    resolveClipboardParagraphStyles(
      clipboardFormat.paragraphStyles,
      score.value.paragraphStyles,
      clipboardFormat.paragraphStyleIds,
    );

  const targetCommands: Command[] = [];

  if (normalizedRange != null) {
    for (let i = normalizedRange.start; i <= normalizedRange.end; i++) {
      if (activeElements.value[i].elementType === formatType.value) {
        applyCopiedFormat(
          activeElements.value[i],
          targetCommands,
          styleIdRemap,
        );
      }
    }
  } else if (
    selectedElement.value != null &&
    selectedElement.value.elementType === formatType.value
  ) {
    applyCopiedFormat(selectedElement.value, targetCommands, styleIdRemap);
  }

  if (targetCommands.length > 0) {
    const commands: Command[] = [];

    if (importedParagraphStyles.length > 0) {
      commands.push(
        scoreCommandFactory.create('update-properties', {
          target: score.value,
          newValues: {
            paragraphStyles: [
              ...score.value.paragraphStyles,
              ...importedParagraphStyles,
            ],
          },
        }),
      );
    }

    commands.push(...targetCommands);

    runWithResizableParagraphStyleRecalc(() => {
      if (commands.length > 1) {
        commandService.value.executeAsBatch(commands);
      } else {
        commandService.value.execute(commands[0]);
      }
    });
    save();
  }
}

function applyCopiedFormat(
  element: ScoreElement,
  commands: Command[],
  styleIdRemap: Map<string, string>,
) {
  if (
    element.elementType === ElementType.TextBox &&
    textBoxFormat.value.format != null
  ) {
    const rewrittenFormat = rewriteClipboardTextBoxFormatParagraphStyleId(
      textBoxFormat.value.format,
      score.value.paragraphStyles,
      styleIdRemap,
      element as TextBoxElement,
    );

    commands.push(
      textBoxCommandFactory.create('update-properties', {
        target: element as TextBoxElement,
        newValues: rewrittenFormat,
      }),
    );
  } else if (
    element.elementType === ElementType.Note &&
    noteFormat.value.format != null
  ) {
    const rewrittenFormat = rewriteClipboardNoteFormatParagraphStyleId(
      noteFormat.value.format,
      score.value.paragraphStyles,
      styleIdRemap,
    );

    commands.push(
      noteElementCommandFactory.create('update-properties', {
        target: element as NoteElement,
        newValues: rewrittenFormat,
      }),
    );
  }
}

function onFileMenuFind() {
  if (searchTextPanelIsOpen.value) {
    searchTextRef.value!.focus();
  } else {
    searchTextPanelIsOpen.value = true;
  }
}

function onFileMenuWindowPreviousTab() {
  selectWorkspaceTab('previous');
}

function onFileMenuWindowNextTab() {
  selectWorkspaceTab('next');
}

function onFileMenuViewPaneVisibility({
  paneId,
  visible,
}: FileMenuViewPaneVisibilityArgs) {
  if (!dialogOpen.value) {
    const isVisible = visible ?? !paneVisibility.value[paneId];
    onPaneVisibilityChange(paneId, isVisible);
  }
}

function onFileMenuViewStatusBarVisibility({
  visible,
}: FileMenuViewStatusBarVisibilityArgs) {
  if (!dialogOpen.value) {
    statusBarIsVisible.value = visible ?? !statusBarIsVisible.value;
  }
}

function onFileMenuViewResetLayout() {
  if (!dialogOpen.value) {
    resetLayout();
  }
}

function onFileMenuViewZoom(args: FileMenuViewZoomArgs) {
  if (dialogOpen.value) {
    return;
  }

  switch (args.type) {
    case 'zoom-in':
      zoomToNearestStep(1);
      break;
    case 'zoom-out':
      zoomToNearestStep(-1);
      break;
    case 'actual-size':
      updateZoom(1);
      break;
    case 'fit':
      updateZoomFitMode(args.mode);
      break;
  }
}

function onFileMenuPreferences() {
  if (!dialogOpen.value) {
    editorPreferencesDialogIsOpen.value = true;
  }
}

function onOpenMcpSetupDialog() {
  if (isElectron() && !dialogOpen.value) {
    mcpSetupDialogIsOpen.value = true;
  }
}

function onOpenAboutDialog() {
  aboutDialogIsOpen.value = true;
}

function onFileMenuGenerateTestFile(testFileType: TestFileType) {
  const workspace = new Workspace();
  workspace.tempFileName = getTempFilename();
  workspace.score = new Score();

  // The ison test page can be used to inspect the ison alignment
  // provided by the font, so we disable the automatic ison alignment
  if (testFileType === TestFileType.Ison) {
    workspace.score.pageSetup.alignIsonIndicators = false;
  }

  workspace.score.staff.elements.unshift(
    ...(TestFileGenerator.generateTestFile(testFileType, fonts.value) || []),
  );
  workspace.hasUnsavedChanges = true;

  addAndSelectWorkspace(workspace);

  currentFilePath.value = null;
}

async function onSearchText(args: { query: string; reverse?: boolean }) {
  const workspace = selectedWorkspace.value;
  const result = textSearchService.findTextInElements(
    args.query,
    activeElements.value,
    selectedElementIndex.value,
    args.reverse ?? false,
  );

  if (result == null) {
    return;
  }
  selectedElement.value = result;
  const isCurrent = () =>
    workspace === selectedWorkspace.value && selectedElement.value === result;
  const pageIndex = result.page - 1;
  const page = pages.value[pageIndex];
  const pageElement = pagesRef.value?.[pageIndex];
  if (page === undefined || pageElement === undefined) {
    return;
  }
  pageElement.scrollIntoView();
  page.isVisible = true;
  await nextTick();
  if (isCurrent()) {
    pageElement.querySelector(`#element-${result.id}`)?.scrollIntoView();
  }
}

function createDefaultModeKey(pageSetup: PageSetup) {
  const defaultTemplate = ModeKeyElement.createFromTemplate(
    modeKeyTemplates[0],
    score.value.pageSetup.useOptionalDiatonicFthoras,
  );

  defaultTemplate.color = pageSetup.modeKeyDefaultColor;
  defaultTemplate.fontSize = pageSetup.modeKeyDefaultFontSize;
  defaultTemplate.strokeWidth = pageSetup.modeKeyDefaultStrokeWidth;

  return defaultTemplate;
}

function createEditorScore() {
  return isBrowser.value ? createNewLibraryScore() : new Score();
}

function createDefaultScore(isRuleset = false) {
  const score = isRuleset ? new Score() : createEditorScore();

  try {
    const pageSetupDefault = localStorage.getItem('pageSetupDefault');

    if (pageSetupDefault) {
      SaveService.LoadPageSetup_v1(
        score.pageSetup,
        JSON.parse(pageSetupDefault),
      );
    }
  } catch (error) {
    console.error(error);
  }

  try {
    const paragraphStylesDefault = localStorage.getItem(
      'paragraphStylesDefault',
    );

    if (paragraphStylesDefault) {
      score.paragraphStyles = SaveService.LoadParagraphStyles_v1(
        JSON.parse(paragraphStylesDefault),
        createDefaultParagraphStyles(),
      );
    }
  } catch (error) {
    console.error(error);
  }

  initializeDefaultHeaderFooters(score);
  if (isRuleset) {
    score.isRuleset = true;
    return score;
  }

  const title = new TextBoxElement();
  title.paragraphStyleId = BUILT_IN_PARAGRAPH_STYLE_IDS.Title;
  title.content = 'Title';
  title.height = Math.round(
    TextMeasurementService.getFontHeight(title.computedFont) * 1.2,
  );
  score.staff.elements.unshift(title, createDefaultModeKey(score.pageSetup));

  return score;
}

// Returns whether the score is now open and selected.
function openScore(args: FileMenuOpenScoreArgs) {
  if (!args.success) {
    return false;
  }

  try {
    // First make sure we don't already have the score open
    const existingWorkspace = workspaces.value.find(
      (x) => x.filePath === args.filePath,
    ) as Workspace;
    if (existingWorkspace != null) {
      selectedWorkspace.value = existingWorkspace;
      return true;
    }

    const { score, repairedFootnoteReferences } =
      SaveService.LoadScoreFromJsonWithRepairs(JSON.parse(args.data));

    // if (score.version !== ScoreVersion) {
    //   alert('This score was created by an older version of the application. It may not work properly');
    // }

    const workspace = new Workspace();
    workspace.hasUnsavedChanges = repairedFootnoteReferences;
    workspace.filePath = args.filePath;
    workspace.tempFileName = getTempFilename();
    workspace.sourceMtimeMs = args.sourceMtimeMs ?? null;
    workspace.sourceSize = args.sourceSize ?? null;
    workspace.score = score;

    addAndSelectWorkspace(workspace);

    selectedElement.value = null;
    return true;
  } catch (error) {
    // Later passes over the same open results skip this file.
    args.success = false;
    showOpenFailedToast(error);
    return false;
  }
}

function showOpenFailedToast(error: unknown) {
  console.error(error);
  showErrorToast(
    t(($) => $.toast.editor.openFailed, { ns: 'toast' }),
    error,
    {
      fallback: t(($) => $.toast.editor.openFailedDescription, { ns: 'toast' }),
    },
  );
}

function openRecoveryCandidate(candidate: RecoveryCandidateArgs) {
  try {
    const existingWorkspace = workspaces.value.find((workspace) => {
      if (candidate.filePath != null) {
        return workspace.filePath === candidate.filePath;
      }

      return workspace.id === candidate.workspaceId;
    }) as Workspace | undefined;

    const { score, repairedFootnoteReferences } =
      SaveService.LoadScoreFromJsonWithRepairs(JSON.parse(candidate.score));

    if (existingWorkspace != null) {
      const previousState = {
        isRecovered: existingWorkspace.isRecovered,
        hasUnsavedChanges: existingWorkspace.hasUnsavedChanges,
        sourceMtimeMs: existingWorkspace.sourceMtimeMs,
        sourceSize: existingWorkspace.sourceSize,
        score: existingWorkspace.score,
      };
      Object.assign(existingWorkspace, {
        isRecovered: true,
        hasUnsavedChanges:
          candidate.hasUnsavedChanges || repairedFootnoteReferences,
        sourceMtimeMs: candidate.sourceMtimeMs,
        sourceSize: candidate.sourceSize,
        score,
      });
      // Keep the open document usable when its recovered score cannot lay out.
      selectWorkspaceOrRestore(existingWorkspace, () =>
        Object.assign(existingWorkspace, previousState),
      );
      selectedElement.value = null;
      return existingWorkspace;
    }

    const workspace = new Workspace();
    workspace.id = candidate.workspaceId;
    workspace.filePath = candidate.filePath;
    workspace.tempFileName = candidate.tempFileName;
    workspace.hasUnsavedChanges =
      candidate.hasUnsavedChanges || repairedFootnoteReferences;
    workspace.isRecovered = true;
    workspace.sourceMtimeMs = candidate.sourceMtimeMs;
    workspace.sourceSize = candidate.sourceSize;
    workspace.score = score;

    addAndSelectWorkspace(workspace);
    selectedElement.value = null;
    return workspace;
  } catch (error) {
    showOpenFailedToast(error);
    return null;
  }
}

async function recoverSelectedRecoveryCandidates(candidateIds: string[]) {
  const selectedCandidates = recoveryCandidates.value.filter((candidate) =>
    candidateIds.includes(candidate.recoveryId),
  );
  const siblingRecoveryIds = getRecoveryCandidateSiblingRecoveryIds(
    recoveryCandidates.value,
    candidateIds,
  );
  const selectedRecoveryIdSet = new Set(candidateIds);
  const discardedSiblingRecoveryIdSet = new Set<string>();

  for (const candidate of selectedCandidates) {
    openRecoveryCandidate(candidate);
  }

  if (siblingRecoveryIds.length > 0) {
    const result =
      await ipcService.discardRecoverySnapshots(siblingRecoveryIds);

    if (!result.success) {
      showReplyErrorToast(
        t(($) => $.toast.editor.recoveryDiscardFailed, { ns: 'toast' }),
        result,
        t(($) => $.toast.editor.recoveryDiscardFailedDescription, {
          ns: 'toast',
        }),
      );
    } else {
      siblingRecoveryIds.forEach((recoveryId) =>
        discardedSiblingRecoveryIdSet.add(recoveryId),
      );
    }
  }

  recoveryCandidates.value = recoveryCandidates.value.filter(
    (candidate) =>
      !selectedRecoveryIdSet.has(candidate.recoveryId) &&
      !discardedSiblingRecoveryIdSet.has(candidate.recoveryId),
  );
  recoveryDialogIsOpen.value = recoveryCandidates.value.length > 0;
}

async function discardSelectedRecoveryCandidates(candidateIds: string[]) {
  const selectedCandidateIds = getRecoveryCandidateGroupRecoveryIds(
    recoveryCandidates.value,
    candidateIds,
  );

  if (selectedCandidateIds.length > 0) {
    const result =
      await ipcService.discardRecoverySnapshots(selectedCandidateIds);

    if (!result.success) {
      showReplyErrorToast(
        t(($) => $.toast.editor.recoveryDiscardFailed, { ns: 'toast' }),
        result,
        t(($) => $.toast.editor.recoveryDiscardFailedDescription, {
          ns: 'toast',
        }),
      );
      return;
    }
  }

  recoveryCandidates.value = recoveryCandidates.value.filter(
    (candidate) => !selectedCandidateIds.includes(candidate.recoveryId),
  );
  recoveryDialogIsOpen.value = recoveryCandidates.value.length > 0;
}

function decideLaterOnRecoveryCandidates() {
  recoveryDialogIsOpen.value = false;
}

function addWorkspace(workspace: Workspace) {
  // Newly opened documents inherit the last-used zoom settings.
  workspace.zoom = editorEnvironment.value.defaultZoom;
  workspace.zoomFitMode =
    editorEnvironment.value.defaultZoomFitMode ??
    (isTouchDevice() ? 'page-width' : null);

  workspaces.value.push(workspace);

  const tab = {
    label: getFileName(workspace),
    key: workspace.id,
  };

  if (tabsRef.value != null) {
    tabsRef.value.addTab(tab);
  } else {
    tabs.value.push(tab);
  }
}

// Selects the workspace, which lays it out. If layout throws, the previous
// selection stays, `restore` undoes whatever the caller changed so the
// workspace can render again, and the layout error propagates.
function selectWorkspaceOrRestore(workspace: Workspace, restore: () => void) {
  const wasSelected = selectedWorkspace.value === workspace;
  try {
    selectedWorkspace.value = workspace;
  } catch (error) {
    try {
      restore();
      // The selection did not change, so lay the restored workspace back out
      // unless `restore` removed it.
      if (wasSelected && workspaces.value.includes(workspace)) {
        save();
      }
    } catch (restoreError) {
      // Report the selection failure, not this one.
      console.error(restoreError);
    }
    throw error;
  }
}

// A new workspace that cannot lay out must not stay behind as a tab that can
// never render.
function addAndSelectWorkspace(workspace: Workspace) {
  addWorkspace(workspace);
  selectWorkspaceOrRestore(workspace, () => detachWorkspace(workspace));
}

// Removes the workspace without selecting another in its place. A caller that
// detaches the selected workspace must select another one.
function detachWorkspace(workspace: Workspace) {
  disposeAutomationWorkspace(workspace);
  cancelLyricsAssignment(workspace);
  clearRecoverySnapshotTimer(workspace.id);

  const index = workspaces.value.indexOf(workspace);

  workspaces.value.splice(index, 1);

  if (tabsRef.value != null) {
    tabsRef.value.removeTab(workspace.id);
  } else {
    const tabIndex = tabs.value.findIndex((tab) => tab.key === workspace.id);

    if (tabIndex >= 0) {
      tabs.value.splice(tabIndex, 1);
    }
  }

  return index;
}

function removeWorkspace(workspace: Workspace) {
  const index = detachWorkspace(workspace);

  if (selectedWorkspace.value === workspace) {
    if (workspaces.value.length > 0) {
      selectedWorkspace.value = workspaces.value[
        Math.min(index, workspaces.value.length - 1)
      ] as Workspace;
    } else {
      // TODO support closing all workspaces
      onFileMenuNewScore();
      libraryHome.show();
    }
  }
}

function onTabClosed(tab: Tab) {
  const workspace = workspaces.value.find((x) => x.id === tab.key) as Workspace;

  if (workspace) {
    // If the workspace is still in our list, then call closeWorkspace.
    // closeWorkspace will decide whether to remove the tab and will
    // explicitly call removeTab. Returning false tells the tab component
    // to not close the tab, so that we can take care of it manually.
    closeWorkspace(workspace);
    return false;
  } else {
    // If we got here, the workspace was already removed by closeWorkspace.
    // We allow the tab component to close the tab by returning true.
    return true;
  }
}

function selectWorkspaceTab(direction: WorkspaceTabNavigationDirection) {
  if (dialogOpen.value || !canNavigateWorkspaceTabs.value) {
    return;
  }

  const currentIndex = tabs.value.findIndex(
    (tab) => tab.key === selectedWorkspace.value.id,
  );

  if (currentIndex < 0) {
    return;
  }

  const offset = direction === 'previous' ? -1 : 1;
  const nextIndex =
    (currentIndex + offset + tabs.value.length) % tabs.value.length;
  const nextTab = tabs.value[nextIndex];
  const nextWorkspace = workspaces.value.find(
    (workspace) => workspace.id === nextTab?.key,
  ) as Workspace | undefined;

  if (nextWorkspace != null) {
    selectedWorkspace.value = nextWorkspace;
  }
}

function selectContextMenuWorkspace(_event: PointerEvent, tab: Tab) {
  contextMenuWorkspaceId.value = tab.key;
}

function resetContextMenuWorkspace() {
  contextMenuWorkspaceId.value = null;
}

function onWorkspaceTabContextMenu(event: PointerEvent) {
  if (contextMenuWorkspaceId.value == null) {
    event.preventDefault();
  }
}

function isEditableContextMenuTarget(event: MouseEvent) {
  // True when the right-click landed inside editable text (a lyric, text box,
  // rich text box, header, or footer), where the native context menu should be
  // used instead of the score menu.
  const target = event.target;
  const element =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  return (
    element != null &&
    ((element instanceof HTMLElement && element.isContentEditable) ||
      element.closest(
        'input, textarea, [contenteditable="true"], [contenteditable="plaintext-only"]',
      ) != null)
  );
}

function onScoreElementContextMenu(element: ScoreElement) {
  scoreContextMenuTarget.value = element;

  // Select the right-clicked element unless it is already part of the current
  // selection, so the menu actions operate on it. The selectedElement setter
  // clears any active range and clears the lyrics selection.
  if (!isSelected(element)) {
    selectedElement.value = element;
  }
}

function resetScoreContextMenu(event: MouseEvent) {
  // Holding a neume selects on a phone, so the desktop menu stays closed.
  if (phoneLayout.value && getPressedNeume(event) !== null) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  scoreContextMenuTarget.value = null;
  scoreMenuPointerDownInside.value = false;

  const target =
    event.target instanceof Element
      ? event.target.closest('.footnote-label, .neanes-footnote')
      : null;
  contextMenuFootnoteId.value =
    target?.getAttribute('data-footnote-id') ?? null;
  if (contextMenuFootnoteId.value !== null) {
    scoreContextMenuTarget.value =
      orderedFootnotes(score.value).find(
        ({ footnote }) => footnote.id === contextMenuFootnoteId.value,
      )?.reference ?? null;
  }

  // Right-clicks inside editable text keep the native context menu: stop the
  // event in the capture phase so reka's trigger on .page-background never opens
  // the score menu, and do NOT preventDefault so the browser's own menu shows.
  if (
    contextMenuFootnoteId.value === null &&
    isEditableContextMenuTarget(event)
  ) {
    event.stopImmediatePropagation();
  }
}

function onScoreContextMenu(event: MouseEvent) {
  // Suppress the score menu on empty canvas (a right-click that was not on an
  // element). Editable-text right-clicks are handled in the capture phase above
  // and never reach here.
  if (scoreContextMenuTarget.value == null) {
    event.preventDefault();
  }
}

function onScoreContextMenuOpenChange(open: boolean) {
  if (!open) {
    scoreContextMenuTarget.value = null;
    contextMenuFootnoteId.value = null;
    scoreMenuPointerDownInside.value = false;
  }
}

function onScoreMenuCloseAutoFocus(event: Event) {
  if (
    selectedWorkspace.value.activeFootnoteId !== null &&
    selectedRichTextBoxElement.value !== null
  ) {
    event.preventDefault();
  }
}

function onScoreMenuContentPointerDown() {
  scoreMenuPointerDownInside.value = true;
}

function onScoreMenuContentPointerUp(event: PointerEvent) {
  // The right-click that opens the menu finishes with a pointerup over the
  // item under the cursor. Because that gesture's pointerdown happened outside
  // the menu, reka's MenuItem treats the release as a click and fires the first
  // item (Cut). Swallow a release whose press did not start inside the menu;
  // genuine clicks press down on the item first, so they are unaffected.
  if (!scoreMenuPointerDownInside.value) {
    event.preventDefault();
  }
  scoreMenuPointerDownInside.value = false;
}

const contextMenuNote = computed(() => {
  return getContextMenuTargetForHomogeneousSelection(isSyllableElement);
});

const contextMenuFootnoteAnchor = computed(() =>
  getContextMenuTargetForHomogeneousSelection(
    (element): element is FootnoteAnchorElement =>
      element instanceof FootnoteAnchorElement,
  ),
);

const contextMenuMartyria = computed(() => {
  return getContextMenuTargetForHomogeneousSelection(isMartyriaElement);
});

const contextMenuModeKey = computed(() => {
  return getContextMenuTargetForHomogeneousSelection(isModeKeyElement);
});

const contextMenuImageBox = computed(() => {
  return getContextMenuTargetForHomogeneousSelection(isImageBoxElement);
});

function getContextMenuSelectedNonEmptyElements() {
  const element = scoreContextMenuTarget.value;

  if (element == null) {
    return [];
  }

  if (selectionRange.value != null && isSelected(element)) {
    return getSelectedNonEmptyElements();
  }

  return element.elementType !== ElementType.Empty ? [element] : [];
}

function getContextMenuSelectedNoteElements() {
  const selectedElements = getContextMenuSelectedNonEmptyElements();

  if (
    selectedElements.length < 2 ||
    !selectedElements.every(isSyllableElement)
  ) {
    return [];
  }

  return selectedElements;
}

function getContextMenuTargetForHomogeneousSelection<T extends ScoreElement>(
  predicate: (element: ScoreElement) => element is T,
) {
  const element = scoreContextMenuTarget.value;

  if (element == null || !predicate(element)) {
    return null;
  }

  const selectedElements = getContextMenuSelectedNonEmptyElements();

  return selectedElements.length > 0 && selectedElements.every(predicate)
    ? element
    : null;
}

const contextMenuHasElementProperties = computed(
  () =>
    contextMenuMartyria.value != null ||
    contextMenuModeKey.value != null ||
    contextMenuImageBox.value != null,
);

const canSaveContextMenuSelectionAsCombo = computed(
  () => getContextMenuSelectedNoteElements().length >= 2,
);

function setContextMenuUseDefaultStyle(
  element: ModeKeyElement,
  value: boolean,
) {
  const wasUsingDefaultStyle = element.useDefaultStyle;

  updateModeKey(element, { useDefaultStyle: value });

  if (wasUsingDefaultStyle && !value) {
    setPaneVisibility('properties', true);
  }
}

function openContextMenuPositioning(element: NoteElement) {
  // Make sure the dialog targets the right-clicked note (it reads the
  // selected element), then open it as the Properties pane button does.
  selectedElement.value = element;
  openSyllablePositioningDialog();
}

function saveContextMenuSelectionAsCombo() {
  const selectedElements = getContextMenuSelectedNoteElements();

  if (selectedElements.length < 2) {
    return;
  }

  addUserNeumeCombination(selectedElements);
}

function openContextMenuChangeKey(element: ModeKeyElement) {
  // Make sure the dialog targets the right-clicked mode key (it reads the
  // selected element), then open it as the Properties pane button does.
  selectedElement.value = element;
  openModeKeyDialog();
}

function closeContextMenuWorkspaces(disposition: CloseWorkspacesDisposition) {
  if (contextMenuWorkspaceId.value == null) {
    return;
  }

  void onCloseWorkspaces({
    disposition,
    workspaceId: contextMenuWorkspaceId.value,
  });
}

function renderTabLabel(tab: Tab) {
  const workspace = workspaces.value.find((x) => x.id === tab.key) as Workspace;

  return workspace ? getFileName(workspace) : '';
}
</script>

<template>
  <div class="editor">
    <div
      v-if="isBrowser"
      ref="browserPrintWarning"
      class="browser-print-warning"
      hidden
    />
    <div v-if="isLoading" class="loading-overlay">
      <Spinner class="size-16" />
    </div>
    <div v-if="isDraggingPdf" class="pdf-drop-overlay">
      <div class="pdf-drop-overlay-message">
        <PhFilePdf class="size-12" />
        {{ t(($) => $.dialog.importPdf.dropHint, { ns: 'dialog' }) }}
      </div>
    </div>
    <input
      ref="pdfPicker"
      type="file"
      class="hidden"
      accept=".pdf,application/pdf"
      @change="selectPdf"
    />
    <FileMenuBar
      v-if="showFileMenuBar"
      v-show="!phoneLayout"
      class="no-print"
      :can-copy-element-link="canCopyElementLink"
      :can-navigate-workspace-tabs="canNavigateWorkspaceTabs"
      :pane-visibility="paneVisibility"
      :show-developer-panels="showDeveloperPanels"
      :status-bar-visible="statusBarIsVisible"
      :zoom="zoom"
      :zoom-fit-mode="zoomFitMode"
      @import-pdf="pdfPicker?.click()"
      @export-mp3="exportMedia('mp3')"
      @export-mp4="exportMedia('mp4')"
    />
    <PhoneTopBar
      v-if="phoneLayout && !phoneFullScreen"
      :mode="phoneMode"
      :title="getFileName(selectedWorkspace)"
      :documents="phoneDocuments"
      :selected-id="selectedWorkspaceId"
      :can-sing="!score.isRuleset"
      @update:mode="setPhoneMode"
      @select-document="selectedWorkspaceId = $event"
      @open-menu="phoneMenuOpen = true"
    />
    <ToolbarMain
      v-if="!phoneLayout"
      v-model:practice-loop="practiceLoop"
      v-model:picking-range-end="pickingRangeEnd"
      :can-start-range="
        isMainStaff && selectedElement?.elementType === ElementType.Note
      "
      :neumes-visible="paneVisibility['neume-selector']"
      :lyrics-visible="paneVisibility.lyrics"
      :can-insert-page-break="isMainStaff"
      :entry-mode="entryMode"
      :zoom="zoom"
      :zoom-fit-mode="zoomFitMode"
      :practice-units="practiceUnits"
      :current-unit="currentUnit"
      :can-play-selection="canPlaySelection"
      :audio-state="audioService.state"
      :audio-options="audioOptions"
      :playback-time="selectedWorkspace.playbackTime"
      :playback-bpm="selectedWorkspace.playbackBpm"
      :neume-keyboard="neumeKeyboard"
      :can-undo="canUndo"
      :can-redo="canRedo"
      @toggle-neumes="
        onPaneVisibilityChange(
          'neume-selector',
          !paneVisibility['neume-selector'],
        )
      "
      @toggle-lyrics="onPaneVisibilityChange('lyrics', !paneVisibility.lyrics)"
      @import-pdf="pdfPicker?.click()"
      @export-mp3="exportMedia('mp3')"
      @export-mp4="exportMedia('mp4')"
      @export-pdf="isBrowser ? onClickPrintScore() : onFileMenuExportAsPdf()"
      @stop-audio="stopAudio"
      @new-score="onFileMenuNewScore"
      @open-score="onClickOpenScore"
      @save-score="onFileMenuSave"
      @print-score="onClickPrintScore"
      @cut="onFileMenuCut"
      @copy="onFileMenuCopy"
      @paste="onFileMenuPaste"
      @undo="onFileMenuUndo"
      @redo="onFileMenuRedo"
      @update:zoom="updateZoom"
      @update:zoom-fit-mode="updateZoomFitMode"
      @update:mode="updatePlaybackMode"
      @update:instrument="updatePlaybackInstrument"
      @update:audio-options-speed="updateAudioOptionsSpeed"
      @add-auto-martyria="addAutoMartyria"
      @update:entry-mode="updateEntryMode"
      @toggle-page-break="togglePageBreak"
      @toggle-line-break="toggleLineBreak($event)"
      @add-tempo="addTempo"
      @add-alternate-line="onFileMenuInsertAlternateLine"
      @add-annotation="onFileMenuInsertAnnotation"
      @add-drop-cap="addDropCap(false)"
      @add-mode-key="onFileMenuInsertModeKey"
      @add-text-box="onFileMenuInsertTextBox"
      @add-text-box-rich="onFileMenuInsertRichTextBox"
      @add-image="onClickAddImage"
      @delete-selected-element="deleteSelectedElement"
      @click="selectedLyrics = null"
      @pick-exercise="pickExercise"
      @play-exercise="playExercise()"
      @play-selection="playSelection"
      @play-audio="playAudio()"
      @open-page-setup="onFileMenuPageSetup"
      @find="onFileMenuFind"
      @open-playback-settings="openPlaybackSettingsDialog"
    />
    <div
      v-if="score.isRuleset"
      class="no-print flex shrink-0 items-center gap-2 border-b bg-background px-2 py-1 text-sm"
    >
      <Button
        variant="outline"
        class="h-10 min-w-10 px-2"
        :aria-label="t(($) => $.menu.insert.inlineTextBox, { ns: 'menu' })"
        :disabled="!isMainStaff || selectedElementIndex < 0"
        @click="insertSheetText()"
        ><PhTextT
      /></Button>
      <Button
        v-if="ruleAction === 'remove'"
        variant="outline"
        class="h-10 min-w-11 px-2"
        :aria-label="
          t(($) => $.toolbar.main.deleteSelectedElement, { ns: 'toolbar' }) +
          ' ='
        "
        @mousedown.prevent
        @click="deleteSelectedElement"
        ><PhTrash /> =</Button
      >
      <Button
        v-else
        variant="outline"
        class="h-10 min-w-11 text-lg"
        :disabled="ruleAction !== 'equals'"
        @mousedown.prevent
        @click="insertRuleSeparator"
        >=</Button
      >
      <Button
        variant="outline"
        class="h-10"
        :disabled="ruleAction !== 'next'"
        @mousedown.prevent
        @click="endRule"
      >
        {{ t(($) => $.toolbar.interpretation.nextRule, { ns: 'toolbar' }) }}
      </Button>
      <span class="min-w-0 text-muted-foreground">{{
        t(($) => $.toolbar.interpretation.summary, {
          ns: 'toolbar',
          number: compiledRuleset?.rules.length ?? 0,
        })
      }}</span>
      <span v-if="!phoneLayout" class="text-muted-foreground">{{
        t(($) => $.toolbar.interpretation.hint, { ns: 'toolbar' })
      }}</span>
    </div>
    <div class="content">
      <PhoneBottomNav
        v-if="phoneLayout && !phoneSinging && !phoneFullScreen"
        v-model="phoneTab"
        class="phone-nav-rail"
      />
      <WorkspaceDockLayout
        :phone="phoneLayout"
        :phone-pane="phonePane"
        :phone-sheet-expanded="phoneTab === 'rules' && phoneStyleEditing"
        :phone-sheet-tall="phoneSheetTall"
        :developer-pane-enabled="showDeveloperPanels"
        :pane-visibility="paneVisibility"
        :pane-layout="editorEnvironment.paneLayout"
        :layout-reset-counter="layoutResetCounter"
        @pane-visibility-change="onPaneVisibilityChange"
        @layout-change="onPaneLayoutChange"
      >
        <template #phone-sheet-header>
          <div class="phone-sheet-header">
            <button
              type="button"
              class="phone-sheet-grip"
              :aria-label="$t(($) => $.toolbar.phone.resize, { ns: 'toolbar' })"
              :aria-expanded="phoneSheetTall"
              @pointerdown="onSheetGripDown"
              @pointerup="onSheetGripUp"
              @click="onSheetGripClick"
            />
            <div class="phone-sheet-title-row">
              <label v-if="phoneTab === 'neumes'" class="phone-sign-search">
                <PhMagnifyingGlass class="size-5 flex-none" />
                <input
                  v-model="phoneSignQuery"
                  type="text"
                  enterkeyhint="search"
                  autocomplete="off"
                  :placeholder="
                    $t(($) => $.toolbar.phone.searchSigns, { ns: 'toolbar' })
                  "
                  :aria-label="
                    $t(($) => $.toolbar.phone.searchSigns, { ns: 'toolbar' })
                  "
                  @focus="phoneSheetTall = true"
                />
                <button
                  v-if="phoneSignQuery"
                  type="button"
                  :aria-label="
                    $t(($) => $.toolbar.phone.clearSearch, { ns: 'toolbar' })
                  "
                  @click="phoneSignQuery = ''"
                >
                  <PhX class="size-4" />
                </button>
              </label>
              <h2 v-else class="phone-sheet-title">{{ phoneTabTitle }}</h2>
              <button
                type="button"
                class="phone-sheet-close"
                :aria-label="
                  $t(($) => $.toolbar.phone.close, { ns: 'toolbar' })
                "
                @click="phoneTab = 'score'"
              >
                <PhX class="size-5" />
              </button>
            </div>
          </div>
        </template>

        <template #neume-selector>
          <PhoneInsertGrid
            v-if="phoneLayout && phoneTab === 'insert'"
            :can-insert-page-break="isMainStaff"
            :has-selection="selectedElement != null"
            @mode-key="onFileMenuInsertModeKey"
            @martyria="addMartyriaFromPhone()"
            @text-box="onFileMenuInsertTextBox()"
            @rich-text-box="onFileMenuInsertRichTextBox"
            @drop-cap="addDropCap(false)"
            @annotation="onFileMenuInsertAnnotation"
            @image="onClickAddImage"
            @line-break="toggleLineBreak(null)"
            @page-break="togglePageBreak"
            @delete="deleteSelectedElement"
          />
          <PhoneSignPalette
            v-else-if="phoneLayout"
            v-model:group="phoneSignGroup"
            v-model:show-other-tools="phoneShowOtherTools"
            v-model:query="phoneSignQuery"
            :page-setup="score.pageSetup"
            :neume-keyboard="neumeKeyboard"
            :has-neume="inspectorContext.kind === 'neume'"
            :has-other-tools="hasOtherTools"
            @select-neume="addQuantitativeNeume"
          >
            <template #marks="{ group }">
              <div class="phone-edit-toolbar">
                <ReuseContextualToolbar :group="group" />
              </div>
            </template>
            <template #tools>
              <div class="phone-edit-toolbar">
                <ReuseContextualToolbar />
              </div>
            </template>
          </PhoneSignPalette>
          <NeumeSelector
            v-else
            class="neume-selector"
            :page-setup="score.pageSetup"
            :neume-keyboard="neumeKeyboard"
            @select-quantitative-neume="addQuantitativeNeume"
          />
        </template>

        <template #common-combos>
          <NeumeComboSelector
            class="neume-combo-selector"
            :page-setup="score.pageSetup"
            @select-neume-combo="addNeumeCombination"
          />
        </template>

        <template #properties>
          <PropertiesPane
            :can-keep-with-next="canSelectedElementKeepWithNext"
            :can-martyria-auto="canSelectedMartyriaAuto"
            :context="inspectorContext"
            :fonts="fonts"
            :inner-neume="toolbarInnerNeume"
            :martyria-layout-revision="toolbarMartyriaLayoutRevision"
            :open-sections="propertiesPaneOpenSections"
            :page-setup="score.pageSetup"
            :paragraph-styles="score.paragraphStyles"
            @update:annotation="updateAnnotation"
            @update:text-box="updateTextBox"
            @update:rich-text-box="updateRichTextBox"
            @update:drop-cap="updateDropCap"
            @update:image-box="updateImageBox"
            @update:lyrics="updateNoteAndSave"
            @update:mode-key="updateModeKey"
            @update:neume="updateNoteAndSave"
            @update:martyria="updateMartyria"
            @update:open-sections="propertiesPaneOpenSections = $event"
            @update:tempo="updateTempo"
            @open-paragraph-styles-dialog="openParagraphStylesDialog"
          />
        </template>

        <template #lyrics>
          <LyricsPane
            :context-label="activeLyricsLabel"
            :locked="lyricsLocked"
            :lyrics="lyrics"
            @activate-staff-lyrics="
              selectedElement = null;
              selectedLyrics = null;
            "
            @update:locked="updateLyricsLocked"
            @update:lyrics="updateStaffLyrics"
            @assign-accepts-lyrics="assignAcceptsLyricsFromCurrentLyrics"
          />
        </template>

        <template #interpretation>
          <div
            v-if="score.isRuleset"
            class="flex size-full flex-col gap-3 overflow-auto p-3 text-sm"
          >
            <p>
              {{ t(($) => $.toolbar.interpretation.hint, { ns: 'toolbar' }) }}
            </p>
            <p
              v-if="compiledRuleset?.invalidLines.length"
              role="alert"
              class="text-destructive"
            >
              {{
                t(($) => $.toolbar.interpretation.invalid, {
                  ns: 'toolbar',
                  lines: compiledRuleset.invalidLines.join(', '),
                })
              }}
            </p>
          </div>
          <RulesetPane
            v-else
            :file-id="score.interpretationFileId"
            :has-embedded="!!score.interpretationRules.length"
            :missing="missingRuleset"
            :count="compiledRuleset?.rules.length"
            :invalid-lines="compiledRuleset?.invalidLines"
            @select="selectRuleset"
            @open="editRuleset"
            @create="createLinkedRuleset"
          >
            <InterpretationPane
              :rules="score.interpretationRules"
              :page-setup="score.pageSetup"
              :selection-signs="interpretationSelectionSigns"
              :neume-keyboard="neumeKeyboard"
              @update:rules="updateInterpretationRules"
              @editing-change="phoneStyleEditing = $event"
            />
          </RulesetPane>
        </template>

        <template #developer>
          <DeveloperPane
            :generated-item-groups="developerPaneGeneratedItemGroups"
            :inspector-rows="developerInspectorRows"
            :line-diagnostics="selectedLineDiagnostics"
            :open-sections="developerPaneOpenSections"
            :selected-element="developerSelectedElement"
            :show-missing-diagnostics-notice="
              developerPaneHasMissingDiagnostics
            "
            :toggles="{
              overlaysEnabled,
              printOverlays,
              showAdjustmentRatios,
              showAnonymousBoxes,
              showCollisionRegions,
              showGuides,
              showGlueWidths,
              showInkBoundingBoxes,
              showLyricBaselines,
              showLyricBoundingBoxes,
              showElementBoxes,
              showNeumeBoundingBoxes,
            }"
            @reload-diagnostics="reloadDeveloperPaneDiagnostics"
            @update:open-sections="developerPaneOpenSections = $event"
            @update:toggle="updateDeveloperToggle"
          />
        </template>

        <template #center>
          <div class="page-container chrome-paper-canvas">
            <div
              v-show="!phoneLayout"
              ref="workspaceTabStripRef"
              class="workspace-tab-strip-host"
            >
              <ContextMenu>
                <ContextMenuTrigger
                  as="div"
                  @contextmenu.capture="resetContextMenuWorkspace"
                  @contextmenu="onWorkspaceTabContextMenu"
                >
                  <!-- @vue-ignore -->
                  <Vue3TabsChrome
                    ref="tabsRef"
                    v-model="selectedWorkspaceId"
                    class="workspace-tab-container"
                    :tabs="tabs"
                    :gap="0"
                    :on-close="onTabClosed"
                    :render-label="renderTabLabel"
                    @contextmenu="selectContextMenuWorkspace"
                  >
                    <template #after>
                      <button
                        class="workspace-tab-new-button"
                        type="button"
                        @click="onFileMenuNewScore"
                      >
                        +
                      </button>
                    </template>
                  </Vue3TabsChrome>
                </ContextMenuTrigger>
                <ContextMenuContent class="chrome-menu">
                  <ContextMenuItem
                    @select="
                      closeContextMenuWorkspaces(
                        CloseWorkspacesDisposition.SELF,
                      )
                    "
                  >
                    <PhX />
                    {{ $t(($) => $.menu.tab.close, { ns: 'menu' }) }}
                  </ContextMenuItem>
                  <ContextMenuItem
                    @select="
                      closeContextMenuWorkspaces(
                        CloseWorkspacesDisposition.OTHERS,
                      )
                    "
                  >
                    <PhXCircle />
                    {{ $t(($) => $.menu.tab.closeOthers, { ns: 'menu' }) }}
                  </ContextMenuItem>
                  <ContextMenuItem
                    @select="
                      closeContextMenuWorkspaces(
                        CloseWorkspacesDisposition.LEFT,
                      )
                    "
                  >
                    <PhArrowLineLeft />
                    {{ $t(($) => $.menu.tab.closeToTheLeft, { ns: 'menu' }) }}
                  </ContextMenuItem>
                  <ContextMenuItem
                    @select="
                      closeContextMenuWorkspaces(
                        CloseWorkspacesDisposition.RIGHT,
                      )
                    "
                  >
                    <PhArrowLineRight />
                    {{ $t(($) => $.menu.tab.closeToTheRight, { ns: 'menu' }) }}
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </div>
            <SearchText
              v-if="searchTextPanelIsOpen"
              ref="searchTextRef"
              v-model:query="searchTextQuery"
              @search="onSearchText"
              @close="searchTextPanelIsOpen = false"
            />
            <ContextMenu
              :press-open-delay="phonePressIsOnNeume ? 2 ** 31 - 1 : 700"
              @update:open="onScoreContextMenuOpenChange"
            >
              <ContextMenuTrigger
                as-child
                class="select-auto"
                @contextmenu.capture="resetScoreContextMenu"
                @contextmenu="onScoreContextMenu"
              >
                <div
                  ref="pageBackgroundRef"
                  class="page-background chrome-paper-canvas"
                  :class="{ phone: phoneLayout, singing: phoneSinging }"
                  @mousedown.capture="blockWhileSinging"
                  @dblclick.capture="blockWhileSinging"
                  @contextmenu.capture="blockWhileSinging"
                  @click.capture="onPhoneScoreClick"
                  @pointerdown.capture="onPhoneScorePointerDown"
                  @pointermove="onPhoneScorePointerMove"
                  @pointerup="cancelPhoneLongPress"
                  @pointercancel="cancelPhoneLongPress"
                  @pointerdown="onScoreDragPointerDown"
                  @scroll="throttled.onScroll"
                  @wheel="
                    playbackScroll.markUserScroll();
                    onPageBackgroundWheel($event);
                  "
                  @touchstart="onPageBackgroundTouchStart"
                  @touchmove="
                    playbackScroll.markUserScroll();
                    onPageBackgroundTouchMove($event);
                  "
                  @touchend="onPageBackgroundTouchEnd"
                  @touchcancel="onPageBackgroundTouchEnd"
                >
                  <div
                    v-for="(page, pageIndex) in filteredPages"
                    :key="`page-${pageIndex}`"
                    ref="pagesRef"
                    v-observe-visibility="{
                      callback: (isVisible: boolean) =>
                        updatePageVisibility(page, isVisible),
                      intersection: pageVisibilityIntersection,
                    }"
                    class="page"
                    :style="getPageStyle(page)"
                    :class="{ print: printMode }"
                  >
                    <ScorePageContent
                      v-if="page.isVisible || printMode"
                      ref="scorePageContents"
                      :score="viewScore"
                      :page="page"
                      :page-index="pageIndex"
                      :workspace-id="selectedWorkspace.id"
                      :metadata="getTokenMetadata(pageIndex)"
                      :is-chapter-opening="
                        runningMarkerPageMetadata[pageIndex]
                          ?.isChapterOpening ?? false
                      "
                      :fonts="fonts"
                      :editor-language="ckeditorLanguage"
                      :zoom="zoom"
                      :print-mode="printMode"
                      :interaction="pageInteraction"
                      :settled-text-boxes="settleFootnoteReferences"
                      :box-height="reflowActive ? getReflowHeight : undefined"
                      :overlays="pageOverlaySettings"
                      v-on="pageHandlers"
                    >
                      <template #header-badge>
                        <Badge
                          v-if="
                            !printMode &&
                            getHeaderForPageIndex(pageIndex) ==
                              selectedHeaderFooterElement
                          "
                          variant="outline"
                          :style="
                            getHeaderFooterBadgeStyle(pageIndex, page, 'header')
                          "
                          class="pointer-events-none absolute z-20 h-auto bg-background/95 px-2 py-0.5 text-[11px]"
                        >
                          {{ getHeaderFooterBadgeLabel(pageIndex, 'header') }}
                        </Badge>
                      </template>

                      <template #footer-badge>
                        <Badge
                          v-if="
                            !printMode &&
                            getFooterForPageIndex(pageIndex) ==
                              selectedHeaderFooterElement
                          "
                          variant="outline"
                          :style="
                            getHeaderFooterBadgeStyle(pageIndex, page, 'footer')
                          "
                          class="pointer-events-none absolute z-20 h-auto bg-background/95 px-2 py-0.5 text-[11px]"
                        >
                          {{ getHeaderFooterBadgeLabel(pageIndex, 'footer') }}
                        </Badge>
                      </template>
                    </ScorePageContent>
                  </div>
                </div>
              </ContextMenuTrigger>
              <FootnoteContextMenu
                :context-menu-footnote-id="contextMenuFootnoteId"
                :context-menu-footnote-anchor="contextMenuFootnoteAnchor"
                :context-menu-martyria="contextMenuMartyria"
                :context-menu-mode-key="contextMenuModeKey"
                :context-menu-image-box="contextMenuImageBox"
                :context-menu-note="contextMenuNote"
                :can-cut-copy-selected="canCutCopySelected"
                :can-paste-selected="canPasteSelected"
                :can-select-all-elements="canSelectAllElements"
                :context-menu-has-element-properties="
                  contextMenuHasElementProperties
                "
                :can-save-context-menu-selection-as-combo="
                  canSaveContextMenuSelectionAsCombo
                "
                :is-main-staff-anchor="
                  contextMenuFootnoteAnchor !== null &&
                  score.staff.elements.includes(contextMenuFootnoteAnchor)
                "
                @close-auto-focus="onScoreMenuCloseAutoFocus"
                @pointer-down="onScoreMenuContentPointerDown"
                @pointer-up="onScoreMenuContentPointerUp"
                @footnote-properties="openFootnoteProperties"
                @cut="onCutScoreElements"
                @copy="onCopyScoreElements"
                @paste="onPasteScoreElements"
                @select-all="onSelectAllScoreElements"
                @update-martyria="updateMartyria"
                @default-style="setContextMenuUseDefaultStyle"
                @update-mode-key="updateModeKey"
                @update-image-box="updateImageBox"
                @save-combo="saveContextMenuSelectionAsCombo"
                @insert-footnote="insertFootnote"
                @edit-footnote="openFootnoteFromContextMenu"
                @remove-footnote="removeFootnote"
                @positioning="openContextMenuPositioning"
                @change-key="openContextMenuChangeKey"
                @show-properties="setPaneVisibility('properties', true)"
              />
            </ContextMenu>
          </div>
        </template>
      </WorkspaceDockLayout>
    </div>
    <div
      v-if="marqueeStyle"
      class="score-marquee no-print"
      :style="marqueeStyle"
    />
    <!-- Defined once, drawn under the score on larger screens and inside the
    phone edit sheet on phones. -->
    <DefineContextualToolbar v-slot="{ group }">
      <div class="contextual-toolbar-panel flex-none w-full min-w-0">
        <template v-if="inspectorContext.kind === 'neume'">
          <ToolbarNeume
            :key="`toolbar-neume-${selectedWorkspace.id}-${inspectorContext.element.id}`"
            :group="group"
            :element="inspectorContext.element"
            :page-setup="score.pageSetup"
            :neume-keyboard="neumeKeyboard"
            :inner-neume="toolbarInnerNeume"
            @update="updateNoteAndSave(inspectorContext.element, $event)"
            @update:inner-neume="toolbarInnerNeume = $event"
            @update:accidental="setAccidental(inspectorContext.element, $event)"
            @update:secondary-accidental="
              setSecondaryAccidental(inspectorContext.element, $event)
            "
            @update:tertiary-accidental="
              setTertiaryAccidental(inspectorContext.element, $event)
            "
            @update:fthora="setFthoraNote(inspectorContext.element, $event)"
            @update:secondary-fthora="
              setSecondaryFthora(inspectorContext.element, $event)
            "
            @update:tertiary-fthora="
              setTertiaryFthora(inspectorContext.element, $event)
            "
            @update:gorgon="setGorgon(inspectorContext.element, $event)"
            @update:secondary-gorgon="
              setSecondaryGorgon(inspectorContext.element, $event)
            "
            @update:klasma="setKlasma(inspectorContext.element)"
            @update:time="setTimeNeume(inspectorContext.element, $event)"
            @update:expression="
              setVocalExpression(inspectorContext.element, $event)
            "
            @update:measure-bar="
              setMeasureBarNote(inspectorContext.element, $event)
            "
            @update:measure-number="
              setMeasureNumber(inspectorContext.element, $event)
            "
            @update:ison="setIson(inspectorContext.element, $event)"
            @update:tie="setTie(inspectorContext.element, $event)"
            @open-syllable-positioning-dialog="openSyllablePositioningDialog"
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'martyria'">
          <ToolbarMartyria
            :can-auto="canSelectedMartyriaAuto"
            :element="inspectorContext.element"
            :page-setup="score.pageSetup"
            :neume-keyboard="neumeKeyboard"
            :inner-neume="toolbarInnerNeume"
            :layout-revision="toolbarMartyriaLayoutRevision"
            @update="updateMartyria(inspectorContext.element, $event)"
            @update:inner-neume="toolbarInnerNeume = $event"
            @update:fthora="setFthoraMartyria(inspectorContext.element, $event)"
            @update:tempo-left="
              setMartyriaTempoLeft(inspectorContext.element, $event)
            "
            @update:tempo="setMartyriaTempo(inspectorContext.element, $event)"
            @update:tempo-right="
              setMartyriaTempoRight(inspectorContext.element, $event)
            "
            @update:measure-bar="
              setMeasureBarMartyria(inspectorContext.element, $event)
            "
            @update:quantitative-neume="
              setMartyriaQuantitativeNeume(inspectorContext.element, $event)
            "
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'mode-key'">
          <ToolbarModeKey
            :element="inspectorContext.element"
            @update="updateModeKey(inspectorContext.element, $event)"
            @update:tempo="setModeKeyTempo(inspectorContext.element, $event)"
            @open-mode-key-dialog="openModeKeyDialog"
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'lyrics'">
          <ToolbarLyrics
            :element="inspectorContext.element"
            :fonts="fonts"
            :paragraph-styles="score.paragraphStyles"
            @update="updateNoteAndSave(inspectorContext.element, $event)"
            @insert:special-character="insertSpecialCharacter"
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'text-box'">
          <ToolbarTextBox
            :element="inspectorContext.element"
            :fonts="fonts"
            :paragraph-styles="score.paragraphStyles"
            @update="updateTextBox(inspectorContext.element, $event)"
            @insert:gorthmikon="insertGorthmikon"
            @insert:pelastikon="insertPelastikon"
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'rich-text-box'">
          <RichTextToolbar
            :element="inspectorContext.element"
            :page-setup="score.pageSetup"
            :fonts="fonts"
            :paragraph-styles="score.paragraphStyles"
            :fallback-paragraph-style="
              inspectorContext.element.inline
                ? resolvedDefaultLyricsStyle
                : resolvedDefaultParagraphStyle
            "
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'annotation'">
          <RichTextToolbar
            :element="inspectorContext.element"
            :page-setup="score.pageSetup"
            :fonts="fonts"
            :paragraph-styles="score.paragraphStyles"
            :fallback-paragraph-style="resolvedAnnotationStyle"
          />
        </template>
        <template v-else-if="inspectorContext.kind === 'drop-cap'">
          <ToolbarDropCap
            :element="inspectorContext.element"
            :fonts="fonts"
            :paragraph-styles="score.paragraphStyles"
            @update="updateDropCap(inspectorContext.element, $event)"
          />
        </template>
      </div>
    </DefineContextualToolbar>
    <ReuseContextualToolbar v-if="hasContextualToolbar && !phoneLayout" />
    <div
      v-if="statusBarIsVisible && !phoneLayout"
      class="status-bar flex w-full flex-none items-center gap-2 chrome-toolbar-surface p-1"
    >
      <ButtonGroup>
        <ButtonGroupText data-slot="button-group-text">
          {{
            $t(($) => $.toolbar.status.pageNumber, {
              ns: 'toolbar',
              currentPageNumber: statusPageNumber,
              pageCount: statusPageCount,
            })
          }}
        </ButtonGroupText>
        <ButtonGroupText data-slot="button-group-text">
          {{
            $t(($) => $.toolbar.status.section, {
              ns: 'toolbar',
              sectionNumber: statusSectionNumber,
              sectionCount: statusSectionCount,
            })
          }}
        </ButtonGroupText>
      </ButtonGroup>
      <ButtonGroup>
        <ButtonGroupText data-slot="button-group-text">
          {{
            $t(($) => $.toolbar.status.line, {
              ns: 'toolbar',
              lineNumber: statusLinePosition.lineNumber,
              lineCount: statusLinePosition.lineCount,
            })
          }}
        </ButtonGroupText>
        <ButtonGroupText data-slot="button-group-text">
          {{
            $t(($) => $.toolbar.status.column, {
              ns: 'toolbar',
              columnNumber: statusColumnPosition.columnNumber,
              columnCount: statusColumnPosition.columnCount,
            })
          }}
        </ButtonGroupText>
        <ButtonGroupText
          v-if="statusNeumeNoteDisplay"
          data-slot="button-group-text"
        >
          {{ statusNeumeNoteDisplay }}
        </ButtonGroupText>
      </ButtonGroup>
    </div>
    <template v-if="phoneLayout">
      <PhoneSelectionBar
        v-if="phoneSelecting && !phoneFullScreen"
        :editing="!phoneSinging"
        :can-copy="canCutCopySelected"
        :can-paste="canPasteSelected"
        :can-play="canPlaySelection"
        @cut="runPhoneSelectionAction('cut')"
        @copy="runPhoneSelectionAction('copy')"
        @paste="runPhoneSelectionAction('paste')"
        @delete="runPhoneSelectionAction('delete')"
        @play="runPhoneSelectionAction('play')"
        @close="closePhoneSelection"
      />
      <PhonePlaybackBar
        v-else-if="phoneSinging && !phoneFullScreen"
        v-model:loop="practiceLoop"
        :audio-state="audioService.state"
        :units="practiceUnits"
        :current-unit="currentUnit"
        :mode="audioOptions.mode"
        :speed="audioOptions.speed"
        :instrument="audioOptions.instrument"
        :tuning="effectiveAudioOptions.tuning"
        :diatonic-intervals="audioOptions.diatonicIntervals"
        @play="playAudio()"
        @stop="stopAudio"
        @pick-unit="pickExercise"
        @update:mode="updatePlaybackMode"
        @update:instrument="updatePlaybackInstrument"
        @update:speed="changePlayback(() => updateAudioOptionsSpeed($event))"
        @update:tuning="updatePhoneTuning"
        @test-tone="playTestTone"
        @full-screen="setPhoneFullScreen(true)"
        @open-settings="openPlaybackSettingsDialog"
      />
      <PhoneEditBar
        v-else-if="!phoneFullScreen"
        :can-undo="canUndo"
        :can-redo="canRedo"
        :audio-state="audioService.state"
        @play="playAudio()"
        @stop="stopAudio"
      />
      <PhoneBottomNav
        v-if="!phoneSinging && !phoneFullScreen"
        v-model="phoneTab"
        class="phone-nav-bottom"
      />
      <div
        v-if="phoneFullScreen"
        class="phone-full-screen-controls no-print"
        data-editor-shortcuts="ignore"
      >
        <button
          type="button"
          :aria-label="
            $t(($) => $.toolbar.phone.exitFullScreen, { ns: 'toolbar' })
          "
          @click="setPhoneFullScreen(false)"
        >
          <PhArrowsIn class="size-6" />
        </button>
        <button
          type="button"
          class="play"
          :aria-label="
            audioService.state === AudioState.Playing
              ? $t(($) => $.dialog.playbackSettings.pause, { ns: 'dialog' })
              : $t(($) => $.dialog.playbackSettings.play, { ns: 'dialog' })
          "
          @click="playAudio()"
        >
          <PhPause
            v-if="audioService.state === AudioState.Playing"
            weight="fill"
            class="size-6"
          />
          <PhPlay v-else weight="fill" class="size-6" />
        </button>
      </div>
      <PhoneMenu
        v-model:open="phoneMenuOpen"
        :editing="!phoneSinging"
        :reflow="phoneReflow"
        @update:reflow="setPhoneReflow"
        @action="onPhoneMenuAction"
      />
      <PhoneShareSheet v-model:file="phoneShareFile" />
      <PhoneHoldName />
    </template>
    <FootnotePropertiesDialog
      v-if="footnotePropertiesDialogIsOpen && editedFootnote !== undefined"
      v-model:open="footnotePropertiesDialogIsOpen"
      :footnote="editedFootnote.footnote"
      :surrounding-elements="footnotePreviewNeighbors"
      :line-elements="footnotePreviewLineElements"
      :anchor="
        editedFootnote.reference instanceof FootnoteAnchorElement
          ? editedFootnote.reference
          : null
      "
      :page-setup="score.pageSetup"
      :paragraph-styles="score.paragraphStyles"
      :automatic-marker="editedFootnote.automaticMarker"
      :rich-text-reference="
        editedFootnote.reference instanceof RichTextBoxElement
      "
      @update="updateFootnoteMarker"
    />
    <ModeKeyDialog
      v-if="modeKeyDialogIsOpen"
      v-model:open="modeKeyDialogIsOpen"
      :element="selectedElement as ModeKeyElement"
      :page-setup="score.pageSetup"
      @update="
        updateModeKeyFromTemplate(selectedElement as ModeKeyElement, $event)
      "
      @update:use-optional-diatonic-fthoras="
        updatePageSetupUseOptionalDiatonicFthoras($event)
      "
    />
    <SyllablePositioningDialog
      v-if="syllablePositioningDialogIsOpen"
      v-model:open="syllablePositioningDialogIsOpen"
      :element="selectedElement as NoteElement"
      :previous-element="previousElementOnLine ?? undefined"
      :next-element="nextElementOnLine ?? undefined"
      :page-setup="score.pageSetup"
      @update="updateNoteAndSave(selectedElement as NoteElement, $event)"
    />
    <PlaybackSettingsDialog
      v-if="playbackSettingsDialogIsOpen"
      v-model:open="playbackSettingsDialogIsOpen"
      :options="effectiveAudioOptions"
      @update:options="updatePlaybackOptions"
      @play-test-tone="playTestTone"
    />
    <EditorPreferencesDialog
      v-if="editorPreferencesDialogIsOpen"
      v-model:open="editorPreferencesDialogIsOpen"
      :options="editorPreferences"
      :page-setup="score.pageSetup"
      @update="updateEditorPreferences"
    />
    <AboutDialog v-if="aboutDialogIsOpen" v-model:open="aboutDialogIsOpen" />
    <McpSetupDialog
      v-if="mcpSetupDialogIsOpen"
      v-model:open="mcpSetupDialogIsOpen"
    />
    <RecoveryDialog
      v-if="recoveryDialogIsOpen"
      v-model:open="recoveryDialogIsOpen"
      :candidates="recoveryCandidates"
      @recover-selected="recoverSelectedRecoveryCandidates"
      @discard-selected="discardSelectedRecoveryCandidates"
      @decide-later="decideLaterOnRecoveryCandidates"
    />
    <PageSetupDialog
      v-if="pageSetupDialogIsOpen"
      v-model:open="pageSetupDialogIsOpen"
      :page-setup="score.pageSetup"
      :paragraph-styles="score.paragraphStyles"
      :fonts="fonts"
      @update="updatePageSetup($event)"
    />
    <component :is="'style'">{{ richTextParagraphStyleCss }}</component>
    <ParagraphStylesDialog
      v-if="paragraphStylesDialogIsOpen"
      v-model:open="paragraphStylesDialogIsOpen"
      :paragraph-styles="score.paragraphStyles"
      :initial-selected-style-id="paragraphStylesDialogSelectedStyleId"
      :fonts="fonts"
      @update="updateParagraphStyles($event)"
    />
    <DocumentPropertiesDialog
      v-if="documentPropertiesDialogIsOpen"
      v-model:open="documentPropertiesDialogIsOpen"
      :document-properties="score.documentProperties"
      @update="updateDocumentProperties($event)"
    />
    <ExportDialog
      v-if="exportDialogIsOpen"
      v-model:open="exportDialogIsOpen"
      v-model:page-range="selectedWorkspace.exportPageRange"
      :loading="exportInProgress"
      :default-format="exportFormat"
      :page-count="exportPageCount"
      :show-item-in-folder-supported="ipcService.isShowItemInFolderSupported()"
      @export-as-png="exportAsPng"
      @export-as-music-xml="exportAsMusicXml"
      @export-as-latex="exportAsLatex"
    />
    <template v-if="richTextBoxCalculation && !settleFootnoteReferences">
      <TextBoxRich
        v-for="element in resizableRichTextBoxElements"
        :key="element.id!"
        class="richTextBoxCalculation"
        :element="element as RichTextBoxElement"
        :footnote-body="footnoteBodyElements.has(element)"
        :footnote-markers="(element as RichTextBoxElement).footnoteMarkers"
        :page-setup="score.pageSetup"
        :fonts="fonts"
        :paragraph-styles="score.paragraphStyles"
        :editor-language="ckeditorLanguage"
        :recalc="true"
        @update:height="
          updateRichTextBoxHeight(element as RichTextBoxElement, $event)
        "
      />
    </template>
    <template v-if="textBoxCalculation && !settleFootnoteReferences">
      <TextBox
        v-for="element in resizableTextBoxElements"
        :key="element.id!"
        class="textBoxCalculation"
        :element="element as TextBoxElement"
        :page-setup="score.pageSetup"
        :fonts="fonts"
        @update:height="updateTextBoxHeight(element as TextBoxElement, $event)"
      />
    </template>
    <WorkspaceTextBoxMeasurement
      v-if="liveTextBoxMeasurement"
      :key="liveTextBoxMeasurement.id"
      :workspace="liveTextBoxMeasurement.workspace"
      :template-pages="liveTextBoxMeasurement.templatePages"
      :measurement-boxes="liveTextBoxMeasurement.measurementBoxes"
      :fonts="fonts"
      :editor-language="ckeditorLanguage"
      @complete="liveLayoutMeasurement.complete"
      @failed="liveLayoutMeasurement.fail"
    />
    <WorkspacePageMeasurement
      v-if="workspacePageMeasurement"
      :workspace="workspacePageMeasurement.workspace"
      :fonts="fonts"
      :editor-language="ckeditorLanguage"
      @ready="completePageMeasurement"
      @failed="failPageMeasurement"
    />
    <WorkspaceTextBoxMeasurement
      v-if="workspaceTextBoxMeasurement"
      :key="workspaceTextBoxMeasurement.id"
      :workspace="workspaceTextBoxMeasurement.workspace"
      :template-pages="workspaceTextBoxMeasurement.templatePages"
      :fonts="fonts"
      :editor-language="ckeditorLanguage"
      @complete="completeWorkspaceTextBoxMeasurement"
      @failed="failWorkspaceTextBoxMeasurement"
    />
  </div>
</template>

<!-- Add "scoped" attribute to limit CSS to this component only -->
<style>
@media print {
  body * {
    visibility: hidden;
    overflow: visible !important;
  }
}
</style>
<style scoped>
.score-marquee {
  border: 1px solid var(--primary);
  background: color-mix(in srgb, var(--primary) 12%, transparent);
}

.pdf-drop-overlay {
  position: fixed;
  z-index: 60;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.pdf-drop-overlay-message {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  padding: 2rem 3rem;
  border: 3px dashed var(--primary);
  border-radius: 1rem;
  background-color: white;
  color: #111;
  font-size: 1.25rem;
}

.loading-overlay {
  position: absolute;
  z-index: 45;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity 0.3s ease;
  color: white;
}

.richTextBoxCalculation,
.textBoxCalculation {
  position: absolute;
  left: -99999999px;
}

.page-container {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/*
 * vue3-tabs-chrome -> chrome tokens. The library ships compile-time hex with
 * no theming surface, so we override its compiled rules here. The tab component
 * is nested under TheEditor's scoped root, so these deep selectors match the
 * library DOM while staying local to the editor.
 */
:deep(.vue3-tabs-chrome) {
  padding: 0;
}

:deep(.vue3-tabs-chrome .tabs-main) {
  border-radius: 0;
  margin: 0;
  padding: 0.5rem 0.5rem 0.5rem 1rem;
}

:deep(.vue3-tabs-chrome .tabs-background) {
  padding: 0;
}

:deep(.vue3-tabs-chrome .tabs-background-divider) {
  display: none;
}

:deep(.vue3-tabs-chrome .tabs-background-content) {
  border-radius: 0;
  background-color: var(--chrome-tab-rest);
}

:deep(.vue3-tabs-chrome .tabs-background-before),
:deep(.vue3-tabs-chrome .tabs-background-after) {
  fill: var(--chrome-tab-rest);
}

:deep(.vue3-tabs-chrome .tabs-item:hover .tabs-background-content) {
  background-color: var(--chrome-tab-hover);
}

:deep(.vue3-tabs-chrome .tabs-item:hover .tabs-background-before),
:deep(.vue3-tabs-chrome .tabs-item:hover .tabs-background-after) {
  fill: var(--chrome-tab-hover);
}

:deep(.vue3-tabs-chrome .tabs-item) {
  border-right: 1px solid var(--chrome-tab-divider);
}

:deep(.vue3-tabs-chrome .tabs-item:last-of-type) {
  border-right: none;
}

:deep(.vue3-tabs-chrome .tabs-item.active .tabs-main) {
  background-color: transparent;
}

:deep(.vue3-tabs-chrome .tabs-item.active .tabs-background-content) {
  border-top: 1px solid var(--chrome-tab-active-border);
  background-color: var(--chrome-tab-active);
}

:deep(.vue3-tabs-chrome .tabs-item.active .tabs-background-before),
:deep(.vue3-tabs-chrome .tabs-item.active .tabs-background-after) {
  fill: var(--chrome-tab-active);
}

:deep(.vue3-tabs-chrome .tabs-item.active .tabs-close) {
  background-color: inherit;
}

:deep(.vue3-tabs-chrome .tabs-close) {
  right: 0.5rem;
}

:deep(.vue3-tabs-chrome .tabs-close-icon) {
  stroke: var(--muted-foreground);
}

:deep(.vue3-tabs-chrome .tabs-close-icon:hover) {
  stroke: var(--foreground);
  background-color: var(--chrome-tab-close-hover);
}

:deep(.vue3-tabs-chrome .tabs-after) {
  z-index: 1;
  display: inline-flex !important;
  right: auto !important;
  width: max-content !important;
  height: 100%;
  overflow: visible;
}

.workspace-tab-strip-host {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

.workspace-tab-container {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  background-color: var(--chrome-tab-strip);
}

.workspace-tab-new-button {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  height: 100%;

  color: inherit;
  font-size: 1.25rem;
  font-weight: bold;
  background-color: var(--chrome-tab-new);
  border: none;
  cursor: default;
}

.workspace-tab-new-button:hover {
  background-color: var(--chrome-tab-action-hover);
}

.page-background {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 2rem 1rem;

  overflow: auto;
  flex: 1;
}

.page-background.phone {
  padding: 8px 6px;
}

.page {
  margin-bottom: 20px;

  margin-left: auto;
  margin-right: auto;

  background-color: var(--chrome-paper);
  color: var(--chrome-paper-foreground);
  overflow: clip;

  position: relative;
}

.editor {
  display: flex;
  flex-direction: column;

  flex: 1;

  height: 100%;
}

.content {
  display: flex;
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

/* Phone layout. The bottom tabs move to a left rail on landscape phones. */
@media (max-height: 520px) {
  .phone-nav-bottom {
    display: none;
  }
}
@media (min-height: 521px) {
  .phone-nav-rail {
    display: none;
  }
}
.phone-sheet-header {
  flex: none;
  padding: 4px 8px 6px;
}
.phone-sheet-grip {
  display: flex;
  width: 96px;
  height: 24px;
  margin: -4px auto 0;
  align-items: center;
  justify-content: center;
  touch-action: none;
}
.phone-sheet-grip::before {
  width: 40px;
  height: 4px;
  border-radius: 2px;
  background: var(--muted-foreground);
  opacity: 0.5;
  content: '';
}
/* Sideways the sheet sits beside the score, so there is no height to drag. */
@media (max-height: 520px) {
  .phone-sheet-grip {
    display: none;
  }
}
/* In Sing the score is read, so holding a word must not select it. */
.page-background.singing,
.page-background.singing :deep(*) {
  user-select: none;
  -webkit-user-select: none;
}
.phone-full-screen-controls {
  position: fixed;
  z-index: 30;
  right: calc(12px + env(safe-area-inset-right));
  bottom: calc(12px + env(safe-area-inset-bottom));
  display: flex;
  gap: 12px;
}
.phone-full-screen-controls button {
  display: inline-flex;
  width: 52px;
  height: 52px;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--background);
  box-shadow: 0 2px 8px rgb(0 0 0 / 20%);
  opacity: 0.85;
}
.phone-full-screen-controls .play {
  color: var(--primary-foreground);
  background: var(--primary);
}
.phone-sheet-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.phone-sheet-title {
  flex: 1;
  padding-inline-start: 8px;
  font-size: 1rem;
  font-weight: 600;
}
.phone-sheet-close {
  display: inline-flex;
  flex: none;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
}
.phone-sign-search {
  display: flex;
  flex: 1;
  min-width: 0;
  height: 42px;
  align-items: center;
  gap: 8px;
  padding-inline: 12px 4px;
  border-radius: 10px;
  color: var(--muted-foreground);
  background: var(--muted);
}
.phone-sign-search input {
  flex: 1;
  min-width: 0;
  height: 100%;
  font-size: 1rem;
  color: var(--foreground);
  background: transparent;
  outline: none;
}
.phone-sign-search button {
  display: inline-flex;
  width: 36px;
  height: 36px;
  align-items: center;
  justify-content: center;
}

.neume-selector {
  flex: 1;
  min-height: 0;
}

.neume-combo-selector {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.mode-header {
  font-size: 1.75rem;
  text-align: center;
}

.print-only {
  display: none;
}

.browser-print-warning {
  display: none;
}

@media print {
  .editor:has(> .browser-print-warning:not([hidden]))
    > :not(.browser-print-warning) {
    display: none !important;
  }

  .browser-print-warning:not([hidden]) {
    display: block;
    visibility: visible;
  }

  .content {
    display: block;
    height: auto;
    overflow: visible;
  }

  .page,
  .page :deep(*) {
    visibility: visible;
  }

  .page-background {
    display: block;
    padding: 0;
  }

  .page-container {
    position: static !important;
    z-index: auto;
    display: block;
    width: auto !important;
    height: auto !important;
    overflow: visible;
    visibility: visible !important;
  }

  .page {
    width: auto;
    height: auto;
    margin-bottom: 0;
    padding: 0;
    break-after: page;
  }

  .workspace-tab-container,
  .workspace-tab-new-button,
  .contextual-toolbar-panel,
  .page-break,
  .line-break,
  .page-break-2,
  .line-break-2,
  .keep-with-next {
    display: none !important;
  }

  .no-print {
    display: none !important;
  }

  .print-only {
    display: block;
  }
}
</style>
