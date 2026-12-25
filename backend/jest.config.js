/** @type {import('jest').Config} */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  // `*.e2e.spec.ts` haqiqiy bazaga yozadi — `npm test` unga tegmaydi.
  // Alohida: `npm run test:db` (ALLOW_DB_SPEC=1 bilan).
  testPathIgnorePatterns: ['\\.e2e\\.spec\\.ts$'],
  transform: { '^.+\\.(t|j)s$': 'ts-jest' },
  collectCoverageFrom: ['**/*.(t|j)s'],
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
  // tsconfig path alias'lari (build'da tsc-alias hal qiladi; testda shu mapper).
  // Dekoratorli DTO/entity importi `reflect-metadata` ni talab qiladi.
  // Ilgari u tasodifan, birinchi `@nestjs/*` importi orqali yuklanardi —
  // import tartibi o'zgarsa spec "Reflect.getMetadata is not a function"
  // bilan yiqilardi. Endi har testda kafolatlangan.
  setupFiles: ['reflect-metadata'],
  moduleNameMapper: {
    '^@common$': '<rootDir>/common',
    '^@common/(.*)$': '<rootDir>/common/$1',
    '^@config/(.*)$': '<rootDir>/config/$1',
    '^@modules/(.*)$': '<rootDir>/modules/$1',
    '^@database/(.*)$': '<rootDir>/database/$1',
    '^@redis$': '<rootDir>/redis',
    '^@redis/(.*)$': '<rootDir>/redis/$1',
    '^@storage$': '<rootDir>/storage',
    '^@storage/(.*)$': '<rootDir>/storage/$1',
  },
};
