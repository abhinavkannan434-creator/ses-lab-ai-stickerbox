export type Locale = "en" | "de";
export type StickerStatus = "preview" | "cancelled" | "mocked";

export interface FixtureSummary {
  id: string;
  title: string;
  previewUrl: string;
  label: "DEMO • PRE-GENERATED";
}

export interface StickerJob {
  id: string;
  status: StickerStatus;
  locale: Locale;
  fixture: FixtureSummary;
  physicalOutput: false;
  createdAt: string;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}

export interface CreateJobRequest {
  requestId: string;
  prompt: string;
  locale: Locale;
}

export interface PrintResult {
  jobId: string;
  status: "mocked";
  mockPrintId: string;
  rasterHash: string;
  physicalOutput: false;
  message: string;
}
