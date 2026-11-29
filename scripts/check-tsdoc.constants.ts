export const TSDOC_CHECKER_CONFIG = {
  SRC_DIR: 'src',
  TS_EXTENSION: '.ts',
  IGNORED_SUFFIXES: ['.constants.ts', '.d.ts', '.spec.ts', '.e2e-spec.ts'] as const,
  TSDOC_PREFIX: '/**',
  DECORATIVE_COMMENT_PREFIX: '/***',
  ANONYMOUS_LABEL: '<anonymous>',
  ENCODING: 'utf8',
  EXIT_CODE_OK: 0,
  EXIT_CODE_ERROR: 1,
} as const;

export const TSDOC_CHECKER_PATTERNS = {
  STRIP_COMMENT_MARKERS: /^\/\*\*|\*\/$|\r|\n|\*/g,
} as const;

export const TSDOC_CHECKER_MESSAGES = {
  HEADER_FAILED: 'TSDoc validation failed — missing TSDoc comment on the following functions:\n',
  SUMMARY_PREFIX: '\nTotal functions without TSDoc:',
  SUMMARY_HINT:
    'Add a /** ... */ TSDoc block above each reported function/method before pushing.\n',
  ALL_VALID_PREFIX: 'TSDoc validation passed:',
  ALL_VALID_SUFFIX: 'file(s) checked with 0 missing TSDoc blocks.\n',
} as const;
