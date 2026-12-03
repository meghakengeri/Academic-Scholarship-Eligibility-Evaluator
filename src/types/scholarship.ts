export type DocumentKey =
  | 'marks_10th'
  | 'marks_12th'
  | 'aadhar_card'
  | 'order_copy'
  | 'bank_passbook'
  | 'photo_copy'
  | 'signature'
  | 'fees_receipt'
  | 'caste_income';

export interface DocumentCatalogEntry {
  key: DocumentKey;
  label: string;
  shortLabel: string;
  description: string;
  referencePlaceholder: string;
  referenceLabel: string;
  optional?: boolean;
  maxAttachments: number;
  attachmentLabels: string[];
}

export const DOCUMENT_CATALOG: DocumentCatalogEntry[] = [
  {
    key: 'marks_10th',
    label: 'Marks Card (10th)',
    shortLabel: '10th Marks',
    description: 'SSLC / CBSE / ICSE Class 10 official marks statement.',
    referenceLabel: '10th Register / Roll No.',
    referencePlaceholder: 'e.g. 2022SSLC88412',
    optional: false,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
  {
    key: 'marks_12th',
    label: 'Marks Card (12th)',
    shortLabel: '12th Marks',
    description: 'PUC / Class 12 senior secondary academic marks card.',
    referenceLabel: '12th Register / Roll No.',
    referencePlaceholder: 'e.g. 2024PUC194021',
    optional: false,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
  {
    key: 'aadhar_card',
    label: 'Aadhar Card',
    shortLabel: 'Aadhar Card',
    description: 'UIDAI identity proof (supports 2 attachments: Front & Back sides).',
    referenceLabel: 'Aadhar Last 4 Digits / VID',
    referencePlaceholder: 'e.g. XXXX-XXXX-4821',
    optional: false,
    maxAttachments: 2,
    attachmentLabels: ['Attachment 1 · Front Side', 'Attachment 2 · Back Side'],
  },
  {
    key: 'bank_passbook',
    label: 'Bank Passbook',
    shortLabel: 'Bank Passbook',
    description: 'Student bank passbook (supports 2 attachments: Front Page & DBT/Details Page).',
    referenceLabel: 'Account Last 4 & IFSC',
    referencePlaceholder: 'e.g. A/C ..7741 · SBIN0001234',
    optional: false,
    maxAttachments: 2,
    attachmentLabels: ['Attachment 1 · Front Page (A/C & IFSC)', 'Attachment 2 · DBT / Details Page'],
  },
  {
    key: 'photo_copy',
    label: 'Photo Copy',
    shortLabel: 'Photo Copy',
    description: 'Recent passport-size colour photograph of the applicant.',
    referenceLabel: 'Photo Verification Tag',
    referencePlaceholder: 'e.g. Passport Photo 2026',
    optional: false,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
  {
    key: 'caste_income',
    label: 'Caste & Income Certificate',
    shortLabel: 'Caste & Income',
    description: 'Valid Tehsildar / Revenue authority caste and annual family income certificate.',
    referenceLabel: 'RD / Certificate Number',
    referencePlaceholder: 'e.g. RD0038123456789',
    optional: false,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
  {
    key: 'signature',
    label: 'Signature',
    shortLabel: 'Signature',
    description: 'Scanned signature of the student applicant on plain white paper.',
    referenceLabel: 'Signature Verification Tag',
    referencePlaceholder: 'e.g. Student Signature 2026',
    optional: false,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
  {
    key: 'order_copy',
    label: 'Order Copy',
    shortLabel: 'Order Copy',
    description: 'Optional seat allotment / admission order copy issued by counseling authority or college.',
    referenceLabel: 'Allotment / Order Number',
    referencePlaceholder: 'e.g. CET-ORD-2024-5102',
    optional: true,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
  {
    key: 'fees_receipt',
    label: 'Fees Receipt',
    shortLabel: 'Fees Receipt',
    description: 'Optional institution tuition & admission fee payment receipt.',
    referenceLabel: 'Fee Receipt Number',
    referencePlaceholder: 'e.g. FEE-2026-0842',
    optional: true,
    maxAttachments: 1,
    attachmentLabels: ['Document Copy (PDF / Image)'],
  },
];

export interface DocumentAttachment {
  id: string;
  slotLabel: string;
  fileName: string;
  fileMimeType: string;
  fileDataUrl?: string;
  keepExistingFile?: boolean;
  uploadedAt: string;
}

export interface StoredDocumentItem {
  key: DocumentKey;
  label: string;
  uploaded: boolean;
  fileName: string;
  fileMimeType: string;
  fileDataUrl?: string;
  attachments?: DocumentAttachment[];
  referenceNumber: string;
  verifiedNote: string;
  updatedAt: string;
}

export type StudentCategory = 'General' | 'OBC' | 'SC' | 'ST' | 'EWS';
export type RationCardType = 'BPL' | 'APL' | 'Antyodaya' | 'None';
export type EducationLevel = 'Class 11-12' | 'Diploma' | 'Undergraduate' | 'Postgraduate';

export interface StudentProfileMetrics {
  tenthPercent: number | '';
  twelfthPercent: number | '';
  stream: string;
  category: StudentCategory;
  annualFamilyIncome: number | '';
  domicileState: string;
  rationCardType: RationCardType;
  annualTuitionFees: number | '';
  aadhaarBankSeeded: boolean;
  educationLevel: EducationLevel;
}

export interface DocumentVaultData {
  documents: Record<DocumentKey, StoredDocumentItem>;
  metrics: StudentProfileMetrics;
  lastSavedAt: string | null;
}

export interface StudentPublicProfile {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
}

export interface CriteriaCheckItem {
  label: string;
  required: string;
  studentValue: string;
  status: 'met' | 'unmet' | 'missing' | 'info';
}

export interface DocumentCheckItem {
  key: DocumentKey;
  label: string;
  requiredByScholarship: boolean;
  optional: boolean;
  providedByStudent: boolean;
  fileName: string;
  referenceNumber: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ScholarshipEvaluationResult {
  id: string;
  eligible: boolean;
  emoji: '😊' | '😔';
  scholarshipName: string;
  provider: string;
  queryInput: string;
  summary: string;
  extractedRequirements: {
    minTenthPercent: number | null;
    minTwelfthPercent: number | null;
    maxAnnualIncome: number | null;
    eligibleCategories: string[];
    requiredDocumentKeys: DocumentKey[];
    otherConditions: string[];
  };
  criteriaChecks: CriteriaCheckItem[];
  documentChecks: DocumentCheckItem[];
  sources: GroundingSource[];
  evaluatedAt: string;
}
