import type { Sent } from '../../api.ts'
import type { Checks, SealCode, SealDetails, WhyNotChecked } from 'kaducreds'
import type { PartKind } from '../../reading/document.ts'
import type { Words } from './es.ts'
import { provenName } from '../names.ts'
import { formatsOf } from './format.ts'

const formats = formatsOf('en-GB')
const { day, dayOf, moment } = formats

type Details<Name extends keyof Checks> = Sent<Checks[Name]['details']>
interface Reason {
  title: string
  text: string
}
const since = (details: Partial<Sent<SealDetails>>): string =>
  details.sealedAt ? `since it was sealed, on ${dayOf(details.sealedAt)}.` : 'since it was sealed.'
const signerOf = ({ signer }: Partial<Sent<SealDetails>>): string =>
  signer?.organization ?? signer?.name ?? '?'
const withoutSeal = 'Without a seal, nobody can tell who made it or whether it has been changed.'

const seal: Record<SealCode, (details: Details<'seal'>) => Reason & { check: string }> = {
  sealed: (details) => ({
    title: 'Nobody has changed it',
    text: since(details),
    check: details.sealedAt
      ? `Nobody has changed anything since it was sealed, on ${moment(details.sealedAt)}.`
      : 'Nobody has changed anything since it was sealed. When that was is not known, because no trusted service proves it.',
  }),
  'not-sealed': () => ({ title: 'It is not sealed', text: withoutSeal, check: 'It has no seal.' }),
  draft: () => ({
    title: 'It is a draft',
    text: `It has not been sealed yet. ${withoutSeal}`,
    check: 'It is a draft for the Europass web issuer: it is not sealed.',
  }),
  malformed: () => ({
    title: 'The seal is badly made',
    text: 'It cannot be read, so it proves nothing.',
    check: 'The seal that it carries cannot be understood.',
  }),
  broken: () => ({
    title: 'Somebody has changed it',
    text: 'It was altered after being sealed. What it says may not be what the issuer wrote.',
    check: 'Somebody has changed it after it was sealed.',
  }),
  untrusted: (details) => ({
    title: 'Nobody trusted answers for the seal',
    text: 'No recognised authority confirms who made it. Anyone can make a seal like this.',
    check: `The seal claims to be from “${signerOf(details)}”, but no recognised authority confirms it.`,
  }),
  'service-withdrawn': ({ certificateIssuer }) => ({
    title: 'Nobody trusted answers for the seal',
    text: 'Whoever gave the certificate of the seal was not authorised to do so.',
    check: `“${certificateIssuer}”, which gave the certificate of the seal, was not authorised at that moment.`,
  }),
  'certificate-expired': ({ sealedAt, certificateValidUntil }) => {
    const text = sealedAt
      ? `It was not valid when the credential was sealed, on ${dayOf(sealedAt)}.`
      : `It expired on ${dayOf(certificateValidUntil!)}, and nothing proves that the credential was sealed before.`
    return {
      title: 'The certificate of the seal had expired',
      text,
      check: `The certificate of the seal: ${text}`,
    }
  },
  'personal-certificate': (details) => ({
    title: 'A person has sealed it',
    text: 'A credential has to be sealed by an organisation.',
    check: `The seal is from a person, “${signerOf(details)}”, and not from an organisation.`,
  }),
  revoked: ({ sealedAt, revocation }) => {
    const date = revocation?.revokedSince && dayOf(revocation.revokedSince)
    return {
      title: 'The certificate of the seal has been revoked',
      text: sealedAt
        ? 'When the credential was sealed, it could no longer be used. Somebody else may have done it.'
        : 'It can no longer be used, and nothing proves that the credential was sealed before. Somebody else may have done it.',
      check: `The certificate of the seal has been revoked${date ? ` since ${date}` : ''}.`,
    }
  },
  'lists-unavailable': () => ({
    title: 'We do not know whether the seal can be trusted',
    text: 'The European lists of who can seal could not be consulted.',
    check:
      'Nobody has changed anything since it was sealed, but it is not known whether who did it can be trusted: the European lists could not be consulted.',
  }),
  'revocation-unknown': ({ certificateIssuer }) => ({
    title: 'We do not know whether the certificate of the seal has been revoked',
    text: 'Whoever gave it has not answered.',
    check: `Nobody has changed anything since it was sealed, but “${certificateIssuer}”, which gave the certificate, has not answered whether it is still valid.`,
  }),
}

const notChecked: Record<WhyNotChecked, string> = {
  'seal-not-trusted': 'Without a seal that is good, we do not look.',
  'type-unknown': 'It says it in a way that this viewer does not know. Ask the issuer.',
  offline: 'This viewer has no connection.',
  'list-unavailable': 'The list of the issuer does not answer. Try again later.',
  'list-wrong': 'Where it says to look, there is no list of the issuer. Ask them.',
}

const kinds: Record<PartKind, string> = {
  person: 'Whose it is',
  achievement: 'What was achieved',
  assessment: 'Assessment',
  activity: 'Activity',
  entitlement: 'Entitlement',
  claim: 'Something else',
  issuer: 'Who issues it',
  credential: 'The file itself',
}

export const en: Words = {
  formats,
  name: 'English',

  viewer: 'Viewer of digital credentials',
  languageOfPage: 'Language of the page',
  secondOpinion: 'Do you want a second opinion?',
  europass: 'Official Europass viewer',
  madeWith: 'Made with Kadu Creds, free software.',

  home: {
    title: 'Check a digital credential',
    lead: 'Do you have a degree or a micro-credential in a file? Open it here to find out whether it is authentic and what it says. It works for those of any European university.',
    choose: 'Choose the file',
    drop: 'or drop it anywhere on this page.',
    endsWith: ['Its name ends in ', ' or '],
    privacy: (institution) =>
      `The file is sent to ${institution ?? 'this server'} only to check it. It is not kept.`,
    dropNow: 'Drop the file to check it',
    checked: 'What is checked',
    questions: [
      {
        title: 'That nobody has changed it',
        text: 'It is sealed when it is issued. If anybody alters a single letter later, the seal is no longer valid.',
      },
      {
        title: 'Who really issued it',
        text: 'The seal carries the name of who made it, and an authority confirms that it is theirs.',
      },
      {
        title: 'Whether it is still valid',
        text: 'That it is already valid, that it has not expired and, if it says where to look, that it has not been withdrawn.',
      },
    ],
    onlyPaper: 'Do you only have a PDF or a printed copy?',
    askForIt: 'It cannot be checked like that. Ask whoever gave it to you for the file of the credential.',
  },

  problems: {
    notCredential: (file) => ({
      title: `“${file}” is not a credential`,
      text: 'Credentials are .jsonld or .json files. A PDF cannot be checked: ask whoever gave it to you for the original file.',
    }),
    tooBig: (file, most) => ({
      title: `“${file}” is too big`,
      text: `It is more than ${most}, which is the most. Are you sure that it is the credential?`,
    }),
    tooDeep: (file) => ({
      title: `“${file}” cannot be read`,
      text: 'It is made in a way that no real credential is. Do not trust it.',
    }),
    tooLong: (file) => ({
      title: 'It has taken too long',
      text: `“${file}” could not be fully checked. We do not know whether it is authentic.`,
    }),
    busy: () => ({
      title: 'Many people are checking credentials',
      text: 'Wait a moment and try again.',
    }),
    failed: (file) => ({
      title: 'Something has failed here',
      text: `It is not your fault, nor that of the file. “${file}” could not be checked, so we do not know whether it is authentic.`,
    }),
    addressNotAllowed: () => ({
      title: 'This viewer does not open credentials from that address',
      text: 'It only opens the ones of some websites. Download the file from wherever it is, and choose it here.',
    }),
    addressNotFound: () => ({
      title: 'There is no credential at that address',
      text: 'It has been removed, or part of the link is missing. Ask whoever sent it to you for the file.',
    }),
    addressFailed: (file) => ({
      title: 'The website where the credential is does not answer',
      text: `“${file}” could not be fetched, so we do not know whether it is authentic.`,
    }),
    offline: (file) => ({
      title: 'There is no connection',
      text: `“${file}” could not be sent. Check your internet connection and try again.`,
    }),
  },
  tryAgain: 'Try again',

  checking: {
    title: 'Checking the credential…',
    usually: 'It usually takes a couple of seconds.',
    long: 'We are consulting the European lists of who can seal. It can take up to half a minute.',
    cancel: 'Cancel',
  },

  verdict: {
    verified: 'It is authentic',
    rejected: 'It is not valid',
    undetermined: 'It could not be fully checked',
  },
  mark: { rejected: 'NOT VALID', undetermined: 'NOT CHECKED' },
  state: { rejected: 'Not valid', undetermined: 'Not fully checked' },
  lead: {
    rejected:
      'Do not accept it. If you need it, ask the person for another one, or ask whoever it says issued it.',
    expired: 'Its issuer is who it says, but it is no longer valid. Ask them whether there is a newer one.',
    'not-yet': 'Its issuer is who it says, but it is not valid yet. Check it again when the day comes.',
    revoked:
      'Its issuer is who it says, but they withdrew it later. Ask them whether another one replaces it.',
    suspended: 'Its issuer is who it says, but they have suspended it. Ask them until when.',
    'not-valid': 'Who it says issues it has sealed it, but it is badly made. Ask them to issue it again.',
  },
  meanwhile: 'In the meantime, do not take it as authentic, nor as false.',
  seeChecks: 'See everything that has been checked',

  reasons: {
    seal: (code, details) => seal[code](details),
    issuer: {
      same: ({ issuer, seal: signer }) => {
        const { name, written } = provenName(issuer, signer)
        return {
          title: `${name} issued it`,
          text: `The seal is in its name.${written ? ` The credential calls it “${written}”.` : ''}`,
        }
      },
      'other-name': ({ issuer, seal: signer }) => ({
        title: 'We do not know whether its issuer has sealed it',
        text: `It says that ${issuer ?? '?'} issues it, but with the tax number of “${signer}”, which is who sealed it. Find out whether they are the same organisation.`,
      }),
      different: ({ issuer, seal: signer }) => ({
        title: 'Another organisation has sealed it',
        text: `It says that ${issuer ?? '?'} issues it, but the seal is in the name of “${signer}”.`,
      }),
      'not-comparable': ({ issuer, seal: signer }) => ({
        title: 'We do not know whether its issuer has sealed it',
        text: `It says that ${issuer ?? '?'} issues it, and the seal is in the name of “${signer}”. They may be the same organisation.`,
      }),
      'not-proven': () => ({ title: 'It is not known who issued it', text: 'The seal does not prove it.' }),
    },
    validity: {
      'in-force': (from, until, isNotRevoked) => {
        const dates = [from && `since ${day(from)}`, until && `until ${day(until)}`].filter(Boolean)
        const rest = [!until && 'It does not expire', isNotRevoked && 'It has not been withdrawn']
        const sentences = [...(dates.length > 0 ? [dates.join(' ')] : []), ...rest.filter(Boolean)]
        return { title: 'It is still valid', text: `${sentences.join('. ')}.` }
      },
      expired: (_, until) => ({ title: 'It has expired', text: `It was valid until ${day(until!)}.` }),
      'not-yet': (from) => ({
        title: 'It is not valid yet',
        text: `It will be valid from ${day(from!)}.`,
      }),
    },
    status: {
      'without-status': () => ({ title: '', text: '' }),
      'not-revoked': () => ({ title: '', text: '' }),
      revoked: () => ({
        title: 'It has been withdrawn',
        text: 'Its issuer says that it is no longer valid.',
      }),
      suspended: () => ({
        title: 'It has been suspended',
        text: 'Its issuer says that, for now, it is not valid.',
      }),
      'not-checked': ({ why }) => ({
        title: 'We do not know whether it has been withdrawn',
        text: notChecked[why!],
      }),
    },
    format: {
      valid: { title: '', text: '' },
      'not-valid': {
        title: 'It does not follow the European format',
        text: 'Required data is missing, or is wrong.',
      },
    },
  },

  file: {
    checkedAt: (date) => `Checked on ${moment(date)}`,
    language: 'Language of the credential',
    print: 'Print',
    another: 'Open another',
  },

  summary: {
    title: 'The essentials',
    marked: 'What it says',
    notToTrust: 'What it says, which cannot be trusted',
    withoutTitle: 'Credential without a title',
    person: 'In the name of',
    personSaid: 'It says that it belongs to',
    issuer: 'Issued by',
    issuerSaid: 'It says it is issued by',
    issuerWritten: (name) => `In the credential: ${name}`,
    date: 'Date',
    credits: 'Credits',
    duration: 'Workload',
    level: 'Level',
    levelNote: 'of the European framework, from 1 to 8',
    validity: 'Validity',
    validUntil: (date) => `Until ${day(date)}`,
    doesNotExpire: 'It does not expire',
  },

  diploma: {
    page: (page) => `Page ${page}`,
    pageOf: (page, pages) => `Page ${page} of ${pages}`,
    alternative: {
      verified: (page) => `Page ${page} of the diploma`,
      rejected: (page) => `Page ${page} of the diploma, from a credential that is not valid`,
      undetermined: (page) => `Page ${page} of the diploma, from a credential that is not fully checked`,
    },
    large: 'Enlarge',
    previous: 'Previous',
    next: 'Next',
    close: 'Close',
    onPaper: {
      verified: (date, where) =>
        `Printed copy. It was checked on ${dayOf(date)}${where}, and it was authentic. Paper proves nothing: check the file.`,
      rejected: (date, where) => `It was checked on ${dayOf(date)}${where}.`,
      undetermined: (date, where) => `It was tried on ${dayOf(date)}${where}.`,
    },
    stampOnPaper: { rejected: 'NOT VALID.', undetermined: 'NOT FULLY CHECKED.' },
    at: (institution) => ` at ${institution}`,
  },

  said: {
    title: 'Everything that the credential says',
    parts: 'Parts of the credential',
    seeing: 'You are looking at',
    whatFor: 'The programme and its parts',
    who: 'Who is who',
    kinds,
    code: (code) => `Code ${code}`,
    grade: 'Grade',
    table: { name: 'Name', type: 'Type', date: 'Date', credits: 'Credits', grade: 'Grade' },
    test: 'Test',
    weight: 'Weight',
    pieces: 'Parts',
    part: 'Part of the programme',
    learned: 'What has been learned',
    aboutEsco: 'The labels are their names in ESCO, the European classification of skills and occupations.',
    inEsco: 'In ESCO',
    sections: {
      assessment: 'How it was assessed',
      activity: 'What was done',
      entitlement: 'What it entitles to',
      claim: 'Also',
    },
    more: 'More data',
    yes: 'Yes',
    no: 'No',
    period: (from, until) =>
      from && until
        ? `From ${day(from)} to ${day(until)}`
        : from
          ? `Since ${day(from)}`
          : `Until ${day(until!)}`,
    notChecked: 'The issuer says so: it is not checked here.',
    picture: 'Picture in the credential',
  },

  checks: {
    title: 'What has been checked',
    states: { ok: 'Right', failed: 'Wrong', unknown: 'Not known', info: 'For your information' },
    names: {
      seal: 'Seal',
      issuer: 'Issuer',
      validity: 'Validity',
      status: 'Withdrawal',
      format: 'Format',
      accreditation: 'Accreditation',
    },
    seal: (code, details) => seal[code](details).check,
    issuer: {
      same: ({ issuer, seal: signer }) =>
        `The seal is in the name of ${signer ?? issuer}, which is who it says issues it.`,
      'other-name': ({ issuer, seal: signer }) =>
        `The seal is in the name of “${signer}”. Who it says issues it has the same identification number, but is called ${issuer ?? '?'}.`,
      different: ({ issuer, seal: signer }) =>
        `The seal is in the name of “${signer}”, and it says that ${issuer ?? '?'} issues it.`,
      'not-comparable': ({ issuer, seal: signer }) =>
        `The seal is in the name of “${signer}”, and it says that ${issuer ?? '?'} issues it. With what there is, it is not possible to know whether they are the same organisation.`,
      'not-proven': ({ issuer }) =>
        `It says that ${issuer ?? '?'} issues it, but without a valid seal nothing proves it.`,
    },
    validity: {
      'in-force': (from, until) =>
        `It is valid${from ? ` since ${day(from)}` : ''}${until ? ` until ${day(until)}` : ' and does not expire'}.`,
      expired: (_, until) => `It expired on ${day(until!)}.`,
      'not-yet': (from) => `It will be valid from ${day(from!)}.`,
    },
    status: {
      'without-status': () =>
        'The credential does not say where to look whether it has been withdrawn. If in doubt, ask the issuer.',
      'not-revoked': () => 'It is not in the list of the ones that its issuer has withdrawn.',
      revoked: () => 'It is in the list of the ones that its issuer has withdrawn: it is no longer valid.',
      suspended: () =>
        'It is in the list of the ones that its issuer has suspended: for now, it is not valid.',
      'not-checked': ({ why }) =>
        `The credential says where to look whether it has been withdrawn. ${notChecked[why!]}`,
    },
    format: {
      valid: 'It follows the European format for digital credentials.',
      'not-valid': 'It does not follow the European format for digital credentials.',
    },
    accreditation: {
      declared: (titles) =>
        `The issuer says that it has ${formats.list(titles.map((title) => `“${title}”`))}. It says so itself: it is not checked here.`,
      'without-accreditation': 'The credential says nothing about the accreditation of its issuer.',
    },
    problems: (count) =>
      count === 1 ? 'What is wrong in the format' : `The ${count} mistakes of the format`,
    problemsNote: 'They are for whoever has made it, just as the European rules give them.',
  },

  seal: {
    title: 'Technical details of the seal',
    signer: 'In the name of',
    identifier: 'Its identifier',
    certificateIssuer: 'Who gave the certificate',
    certificateDates: 'The certificate is valid',
    revocation: 'Revoked',
    notRevoked: (date) => `No, as of ${dayOf(date)}.`,
    revokedSince: (date) => `Yes, since ${dayOf(date)}.`,
    revocationUnknown: 'Not known.',
    embedded: 'The proof is inside the credential.',
    sealedAt: 'When it was sealed',
    claimedDate: (date) => `It says on ${moment(date, true)}, but nothing trusted proves it.`,
    provenBy: 'Who proves it',
    level: 'Level',
    levels: {
      B: 'Only the seal. When the certificate expires, it will not be possible to check it.',
      T: 'It is known when it was sealed. When the certificate expires, it may not be possible to check it.',
      LT: 'It carries everything that is needed to check it.',
      LTA: 'It will be possible to check it even when the certificate has expired.',
    },
    trust: 'Why it is trusted',
    noTrust: 'It is not trusted.',
    trustUnknown: 'Not known: the European lists could not be consulted.',
    byConfiguration: (institution) =>
      institution
        ? `${institution} trusts its authority.`
        : 'This viewer has been told to trust its authority.',
    notInLists: 'It is not in the European lists.',
    byList: (provider, country) => `${provider} is in the European trusted list of ${country}.`,
    qualified: 'The certificate is qualified: it has the highest legal value in the whole European Union.',
    reason: 'Technical reason',
  },

  properties: {
    accreditation: 'Accreditation',
    accreditingAgent: 'Accredited by',
    additionalNote: 'Notes',
    address: 'Address',
    admissionProcedure: 'Admission',
    altLabel: 'Also called',
    applicationDeadline: 'Application deadline',
    assessedBy: 'Assessed by',
    attachment: 'Attachments',
    awardedBy: 'Awarded by',
    awardingBody: 'Awarded by',
    awardingDate: 'Date',
    awardingOpportunity: 'Awarding opportunity',
    birthName: 'Birth name',
    category: 'Type',
    citizenshipCountry: 'Nationality',
    contactHour: 'Class hours',
    contactPoint: 'Contact',
    countryCode: 'Country',
    creditPoint: 'Credits',
    creditReceived: 'Credits',
    credentialProfiles: 'Type of credential',
    dateIssued: 'Date',
    dateOfBirth: 'Date of birth',
    dcType: 'Type',
    definition: 'Definition',
    description: 'Description',
    directedBy: 'Directed by',
    duration: 'Duration',
    eIDASIdentifier: 'European identifier',
    educationLevel: 'European level',
    educationSubject: 'Subject',
    educationalSystemNote: 'Education system',
    elmSubject: 'Subject',
    emailAddress: 'Email',
    endDate: 'End',
    entitlementStatus: 'Status',
    entitlesTo: 'Entitles to',
    entitledBy: 'Entitled by',
    entryRequirement: 'Requirements',
    eqfLevel: 'European level',
    evidence: 'Evidence',
    evidenceStatement: 'Statement',
    evidenceTarget: 'What it shows',
    expirationDate: 'Expires',
    expiryDate: 'Expires',
    familyName: 'Family name',
    framework: 'Framework',
    fullAddress: 'Address',
    fullName: 'Full name',
    gender: 'Gender',
    generalisationOf: 'Includes',
    geographicName: 'Place',
    givenName: 'Given name',
    grade: 'Grade',
    gradeStatus: 'Result',
    gradingScheme: 'Scale',
    grant: 'Grant',
    groupMemberOf: 'Belongs to',
    hasPart: 'Parts',
    hasSubOrganization: 'Organisations under it',
    homepage: 'Website',
    idVerification: 'Identity',
    identifier: 'Identifier',
    image: 'Picture',
    influencedBy: 'Activities',
    influences: 'Influences',
    isPartOf: 'Is part of',
    isPartialQualification: 'Is a part of a qualification',
    issuanceDate: 'Issued',
    issued: 'Issued',
    landingPage: 'Website',
    language: 'Language',
    learningOpportunity: 'Course',
    learningOutcome: 'What is learned',
    learningOutcomeSummary: 'What it prepares for',
    learningSchedule: 'Schedule',
    learningSetting: 'Type of learning',
    legalName: 'Name',
    levelOfCompletion: 'Completed (%)',
    limitField: 'Field',
    limitJurisdiction: 'Where it is valid',
    limitOccupation: 'For which occupation',
    limitNationalOccupation: 'For which occupation',
    limitOrganisation: 'In which organisation',
    limitQualification: 'For which qualification',
    location: 'Place',
    logo: 'Logo',
    maximumDuration: 'Maximum duration',
    maximumScore: 'Highest grade',
    member: 'Members',
    memberOf: 'Belongs to',
    minimumScore: 'Lowest grade',
    mode: 'Mode',
    nationalID: 'Identity document',
    nqfLevel: 'National level',
    patronymicName: 'Patronymic',
    phone: 'Telephone',
    placeOfBirth: 'Place of birth',
    priceDetail: 'Price',
    provenBy: 'Assessment',
    proves: 'Proves',
    providedBy: 'Provided by',
    publisher: 'Published by',
    qualificationCode: 'Code of the qualification',
    registration: 'Tax identification',
    relatedESCOSkill: 'ESCO skills',
    relatedSkill: 'Skills',
    report: 'Report',
    resultDistribution: 'Results of the others',
    reusabilityLevel: 'How widely it is used',
    reviewDate: 'Review',
    scheduleInformation: 'Calendar',
    score: 'Score',
    shortenedGrading: 'Grade compared with the others',
    spatialCode: 'Area',
    specialisationOf: 'Is a type of',
    startDate: 'Start',
    status: 'Status',
    subOrganizationOf: 'Is under',
    supplementaryDocument: 'More documents',
    targetGroup: 'Who it is for',
    taxIdentifier: 'Tax identification',
    temporal: 'When',
    termsOfUse: 'Terms of use',
    thematicArea: 'Field',
    title: 'Full name',
    validFrom: 'Valid from',
    validUntil: 'Valid until',
    vatIdentifier: 'VAT number',
    verificationCheck: 'Check',
    volumeOfLearning: 'Workload',
    workload: 'Workload',
  },
  activityDescription: 'Contents',
}
