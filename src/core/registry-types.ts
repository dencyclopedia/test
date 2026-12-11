// Types for registry/models.json (see registry/schema.json and PLAN.md §5.3).

export type ModelStatus = "stable" | "experimental" | "hidden";
export type Family =
  "kokoro" | "supertonic" | "kitten" | "phonon" | "piper" | "pocket" | "espeak";

export interface ModelLicense {
  id: string;
  url: string;
  /** null only on a model whose voices carry their own licenses (Piper). */
  commercialUse: boolean | null;
  attribution: string | null;
  restrictions: string | null;
}

export interface VoiceLicense {
  id: string;
  url?: string;
  commercialUse: boolean;
  attribution: string | null;
}

export interface Weight {
  file: string;
  url: string;
  bytes: number;
  sha256: string;
  variant: string;
}

export interface Setting {
  key: string;
  label: string;
  type: "range" | "select" | "toggle";
  min?: number;
  max?: number;
  step?: number;
  default?: unknown;
  options?: { value: unknown; label: string }[];
  /** Where the tool shows it; speed defaults to main, everything else to advanced. */
  tier?: "main" | "advanced";
  /** One-line help; the raw engine parameter name goes here for developers. */
  help?: string;
}

export interface Voice {
  id: string;
  name: string;
  languages: string[];
  accent: string | null;
  gender: "female" | "male" | "neutral";
  genderAsPublished: string | null;
  grade?: string | null;
  hidden?: boolean;
  license: VoiceLicense;
  sample: string | null;
  sampleText: string | null;
  measured: { medianPitchHz: number; wordsPerMinute: number } | null;
}

export interface Model {
  id: string;
  name: string;
  family: Family;
  pageSlug: string | null;
  engine: string;
  version: string;
  status: ModelStatus;
  hiddenReason?: string;
  upstreamStatus: "maintained" | "archived" | "unknown";
  source: {
    homepage: string;
    repo: string;
    revision: string | null;
    weightsRepo?: { repo: string; revision: string | null };
  };
  weights: Weight[];
  sampleRate: number | null;
  device: {
    webgpu: "preferred" | "supported" | "unsupported" | "unknown";
    wasm: "preferred" | "supported" | "unsupported" | "unknown";
    minMemoryMB: number | null;
  };
  languages: string[];
  license: ModelLicense;
  settings: Setting[];
  voices: Voice[];
  notes?: string;
}

export interface Registry {
  models: Model[];
}
