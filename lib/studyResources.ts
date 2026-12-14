import { DRIVE_FOLDER_ID } from './constants';

export interface StudyResourceItem {
  label: string;
  url: string;
  description: string;
}

/**
 * Optional per-organ-system Google Drive subfolder IDs inside the Shared Board Review Drive.
 * When a category has a subfolder ID mapped here, "Board Review Materials (Shared Drive)"
 * opens that subfolder directly; otherwise it opens the root DRIVE_FOLDER_ID.
 *
 * Example:
 *   Cardiovascular: '1AbCDefGhIjKlMnOpQrStUvWxYz',
 */
export const SYSTEM_DRIVE_SUBFOLDER_IDS: Partial<Record<string, string>> = {};

/**
 * Builds the Ascension SSO-compatible Shared Google Drive URL for a given organ system.
 */
export function getSharedDriveUrl(
  category?: string | null,
  userEmail?: string | null
): string {
  const folderId =
    (category && SYSTEM_DRIVE_SUBFOLDER_IDS[category]) || DRIVE_FOLDER_ID;
  const authParam = userEmail ? `&authuser=${encodeURIComponent(userEmail)}` : '';
  return `https://drive.google.com/drive/folders/${folderId}?usp=drive_link${authParam}`;
}

/**
 * Authoritative, stable clinical society guideline hubs mapped to the 15 canonical ABFM Organ Systems.
 */
export const SYSTEM_STUDY_RESOURCES: Record<string, StudyResourceItem[]> = {
  Cardiovascular: [
    {
      label: 'ACC/AHA Guidelines',
      url: 'https://www.acc.org/Guidelines',
      description: 'ACC/AHA Cardiovascular Clinical Practice Guidelines',
    },
    {
      label: 'AAFP Cardiovascular',
      url: 'https://www.aafp.org/pubs/afp/topics/by-topic.html',
      description: 'AAFP clinical topic reviews in cardiology',
    },
  ],
  Endocrine: [
    {
      label: 'ADA Standards of Care',
      url: 'https://diabetesjournals.org/care/issue',
      description: 'American Diabetes Association Standards of Care in Diabetes',
    },
    {
      label: 'Endocrine Society Guidelines',
      url: 'https://www.endocrine.org/clinical-practice-guidelines',
      description: 'Endocrine Society Clinical Practice Guidelines',
    },
  ],
  Gastrointestinal: [
    {
      label: 'ACG Guidelines',
      url: 'https://gi.org/guidelines/',
      description: 'American College of Gastroenterology Clinical Guidelines',
    },
    {
      label: 'AGA Guidelines',
      url: 'https://gastro.org/guidelines/',
      description: 'American Gastroenterological Association Guidelines',
    },
  ],
  'Hematologic/Immune': [
    {
      label: 'ASH Guidelines',
      url: 'https://www.hematology.org/education/clinicians/guidelines-and-quality-care/clinical-practice-guidelines',
      description: 'American Society of Hematology Clinical Practice Guidelines',
    },
    {
      label: 'NIH NHLBI Blood Topics',
      url: 'https://www.nhlbi.nih.gov/health',
      description: 'NHLBI hematology and anemia clinical resources',
    },
  ],
  'Infectious Disease': [
    {
      label: 'IDSA Guidelines',
      url: 'https://www.idsociety.org/practice-guideline/practice-guidelines/',
      description: 'Infectious Diseases Society of America Practice Guidelines',
    },
    {
      label: 'CDC STI & ID Guidance',
      url: 'https://www.cdc.gov/std/treatment-guidelines/default.htm',
      description: 'CDC STI and infectious disease treatment guidelines',
    },
  ],
  Musculoskeletal: [
    {
      label: 'ACR Guidelines',
      url: 'https://rheumatology.org/clinical-practice-guidelines',
      description: 'American College of Rheumatology Clinical Guidelines',
    },
    {
      label: 'AAFP Musculoskeletal',
      url: 'https://www.aafp.org/pubs/afp/topics/by-topic.html',
      description: 'AAFP sports medicine and orthopedic evaluations',
    },
  ],
  Nephrologic: [
    {
      label: 'KDIGO Guidelines',
      url: 'https://kdigo.org/guidelines/',
      description: 'Kidney Disease: Improving Global Outcomes Guidelines',
    },
    {
      label: 'AUA Guidelines',
      url: 'https://www.auanet.org/guidelines-and-quality/guidelines',
      description: 'American Urological Association Clinical Guidelines',
    },
  ],
  Neurologic: [
    {
      label: 'AAN Guidelines',
      url: 'https://www.aan.com/Guidelines',
      description: 'American Academy of Neurology Practice Guidelines',
    },
    {
      label: 'AHA/ASA Stroke',
      url: 'https://www.ahajournals.org/journal/str',
      description: 'AHA/ASA Stroke and Cerebrovascular Guidelines',
    },
  ],
  'Population Health/Epidemiology': [
    {
      label: 'USPSTF Recommendations',
      url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation-topics',
      description: 'U.S. Preventive Services Task Force A & B Recommendations',
    },
    {
      label: 'CDC Immunization Schedules',
      url: 'https://www.cdc.gov/vaccines/hcp/imz-schedules/index.html',
      description: 'CDC Child, Adolescent, and Adult Immunization Schedules',
    },
  ],
  'Psychiatric/Behavioral': [
    {
      label: 'APA Practice Guidelines',
      url: 'https://www.psychiatry.org/psychiatrists/practice/clinical-practice-guidelines',
      description: 'American Psychiatric Association Practice Guidelines',
    },
    {
      label: 'USPSTF Behavioral Health',
      url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation-topics',
      description: 'USPSTF depression, anxiety, and substance screening guidance',
    },
  ],
  Pulmonary: [
    {
      label: 'GOLD COPD',
      url: 'https://goldcopd.org/gold-reports/',
      description: 'Global Initiative for Chronic Obstructive Lung Disease Reports',
    },
    {
      label: 'GINA Asthma',
      url: 'https://ginasthma.org/reports/',
      description: 'Global Initiative for Asthma Strategy Reports',
    },
  ],
  'Reproductive/Female': [
    {
      label: 'ACOG Clinical Guidance',
      url: 'https://www.acog.org/clinical',
      description: 'American College of Obstetricians and Gynecologists Guidance',
    },
    {
      label: 'CDC US MEC/SPR',
      url: 'https://www.cdc.gov/contraception/hcp/contraceptive-guidance/index.html',
      description: 'CDC Contraceptive Medical Eligibility Criteria',
    },
  ],
  'Reproductive/Male': [
    {
      label: 'AUA Guidelines',
      url: 'https://www.auanet.org/guidelines-and-quality/guidelines',
      description: 'American Urological Association Male GU & Urology Guidelines',
    },
    {
      label: 'USPSTF Screening',
      url: 'https://www.uspreventiveservicestaskforce.org/uspstf/recommendation-topics',
      description: 'USPSTF prostate and male preventive screening guidance',
    },
  ],
  'Skin/Subcutaneous': [
    {
      label: 'AAD Guidelines',
      url: 'https://www.aad.org/member/clinical-quality/guidelines',
      description: 'American Academy of Dermatology Clinical Guidelines',
    },
    {
      label: 'AAFP Dermatology',
      url: 'https://www.aafp.org/pubs/afp/topics/by-topic.html',
      description: 'AAFP primary care dermatology reviews',
    },
  ],
  'Special Sensory': [
    {
      label: 'AAO-HNS Guidelines',
      url: 'https://www.entnet.org/quality-practice/clinical-practice-guidelines/',
      description: 'American Academy of Otolaryngology Clinical Guidelines',
    },
    {
      label: 'AAP Pediatrics',
      url: 'https://publications.aap.org/pediatrics',
      description: 'American Academy of Pediatrics ENT & Vision Guidance',
    },
  ],
};

/**
 * Returns up to 2 recommended authoritative study resources matching a question's
 * primary (and optional secondary) organ system.
 */
export function getRecommendedStudyResources(
  category?: string | null,
  secondarySystem?: string | null
): StudyResourceItem[] {
  const results: StudyResourceItem[] = [];
  const seenLabels = new Set<string>();

  const primaryList = category ? SYSTEM_STUDY_RESOURCES[category] || [] : [];
  for (const item of primaryList) {
    if (!seenLabels.has(item.label)) {
      results.push(item);
      seenLabels.add(item.label);
    }
    if (results.length >= 2) return results;
  }

  if (secondarySystem && secondarySystem !== category) {
    const secondaryList = SYSTEM_STUDY_RESOURCES[secondarySystem] || [];
    for (const item of secondaryList) {
      if (!seenLabels.has(item.label)) {
        results.push(item);
        seenLabels.add(item.label);
      }
      if (results.length >= 2) return results;
    }
  }

  return results;
}
