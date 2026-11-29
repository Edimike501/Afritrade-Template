#!/usr/bin/env node

/**
 * Interactive Monorepo Scaffolding CLI
 *
 * Generates a production-grade, enterprise TypeScript monorepo based on the
 * AfriTrade Connect architecture:
 * - Turborepo + pnpm workspaces + SWC/TypeScript
 * - 3 Shared Packages: @scope/shared (Zod schemas), @scope/ui (design system), @scope/hooks (3-tier TanStack Query)
 * - 3 Apps: apps/api (NestJS modular monolith + Prisma + Redis), apps/web (Next.js), apps/admin (Next.js)
 * - Docker Compose (PostgreSQL, Redis, Adminer)
 * - Strict verification gates, Jest tests, and linting
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const rl = readline.createInterface({ input, output });

async function prompt(question, defaultValue) {
  const answer = await rl.question(defaultValue ? `${question} (${defaultValue}): ` : `${question}: `);
  return answer.trim() || defaultValue;
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

async function writeFile(filePath, content) {
  await ensureDir(path.dirname(filePath));
  await fs.writeFile(filePath, content.trimStart(), 'utf-8');
}

async function main() {
  console.log('\n======================================================');
  console.log('🚀 Enterprise Monorepo Scaffolding Generator');
  console.log('   Template: NestJS + Next.js + Turborepo + pnpm');
  console.log('======================================================\n');

  const projectName = await prompt('Project Name (kebab-case)', 'my-platform');
  const sanitizedName = projectName.toLowerCase().replace(/[^a-z0-9-]/g, '-');
  
  const defaultScope = `@${sanitizedName}`;
  const scope = await prompt('Package Scope / Namespace', defaultScope);
  const description = await prompt('Project Description', 'Enterprise multi-sided platform built with Next.js & NestJS');
  const targetDirInput = await prompt('Target Directory', path.resolve(process.cwd(), '..', sanitizedName));
  const targetDir = path.resolve(targetDirInput);

  const apiPort = await prompt('Backend API Port', '4040');
  const webPort = await prompt('Web App Port', '3000');
  const adminPort = await prompt('Admin App Port', '3001');
  const dbName = await prompt('PostgreSQL Database Name', sanitizedName.replace(/-/g, '_'));

  console.log('\nGenerating monorepo at:', targetDir);
  console.log(`- Project Name: ${sanitizedName}`);
  console.log(`- Scope:        ${scope}`);
  console.log(`- API Port:     ${apiPort}`);
  console.log(`- Web Port:     ${webPort}`);
  console.log(`- Admin Port:   ${adminPort}`);
  console.log(`- Database:     ${dbName}\n`);

  rl.close();

  await ensureDir(targetDir);

  // 1. Root configuration files
  console.log('📦 Generating root workspace configuration...');

  // package.json
  await writeFile(
    path.join(targetDir, 'package.json'),
    JSON.stringify(
      {
        name: sanitizedName,
        private: true,
        version: '0.1.0',
        description,
        packageManager: 'pnpm@10.0.0',
        engines: { node: '>=22.0.0' },
        scripts: {
          dev: 'turbo run dev',
          build: 'turbo run build',
          lint: 'turbo run lint',
          typecheck: 'turbo run typecheck',
          test: 'turbo run test',
          'test:cov': 'turbo run test:cov',
          'test:integration': 'pnpm --filter api test:integration',
          'db:up': 'docker compose up -d --wait',
          'db:down': 'docker compose down',
          'db:reset': 'docker compose down -v && pnpm db:up',
          'migrate:dev': 'pnpm --filter api run migrate:dev',
          'migrate:deploy': 'pnpm --filter api run migrate:deploy',
          seed: `pnpm --filter ${scope}/shared build && pnpm --filter api run seed`,
          'db:studio': 'pnpm --filter api run studio',
          format: 'prettier --write "**/*.{ts,tsx,md,json}"',
          clean: 'node scripts/clean.mjs',
        },
        devDependencies: {
          '@eslint/js': '^10.0.1',
          '@swc/core': '^1.5.0',
          '@swc/jest': '^0.2.0',
          '@types/jest': '^30.0.0',
          '@types/node': '^22.0.0',
          eslint: '^10.12.0',
          husky: '^9.0.0',
          jest: '^30.0.0',
          prettier: '^3.3.0',
          turbo: '^2.1.0',
          typescript: '^5.9.3',
          'typescript-eslint': '^8.20.0',
        },
        pnpm: {
          onlyBuiltDependencies: ['@prisma/engines', 'esbuild', 'prisma', '@nestjs/core'],
        },
      },
      null,
      2
    ) + '\n'
  );

  // pnpm-workspace.yaml
  await writeFile(
    path.join(targetDir, 'pnpm-workspace.yaml'),
    `packages:
  - "apps/*"
  - "packages/*"
onlyBuiltDependencies:
  - "@prisma/engines"
  - esbuild
  - prisma
  - "@nestjs/core"
`
  );

  // turbo.json
  await writeFile(
    path.join(targetDir, 'turbo.json'),
    JSON.stringify(
      {
        $schema: 'https://turbo.build/schema.json',
        globalEnv: [
          'DATABASE_URL',
          'REDIS_URL',
          'NODE_ENV',
          'JWT_ACCESS_SECRET',
        ],
        tasks: {
          build: {
            dependsOn: ['^build'],
            outputs: ['dist/**', '.next/**', '!.next/cache/**'],
          },
          dev: {
            dependsOn: ['^build'],
            cache: false,
            persistent: true,
          },
          lint: { dependsOn: ['^build'] },
          typecheck: { dependsOn: ['^build'] },
          test: { dependsOn: ['^build'] },
          'test:cov': { dependsOn: ['^build'], outputs: ['coverage/**'] },
          'test:integration': {
            dependsOn: ['^build'],
            cache: false,
            passThroughEnv: [
              'DATABASE_URL',
              'REDIS_URL',
              'NODE_ENV',
              'JWT_ACCESS_SECRET',
            ],
          },
        },
      },
      null,
      2
    ) + '\n'
  );

  // tsconfig.base.json
  await writeFile(
    path.join(targetDir, 'tsconfig.base.json'),
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          strict: true,
          noImplicitOverride: true,
          esModuleInterop: true,
          skipLibCheck: true,
          forceConsistentCasingInFileNames: true,
          resolveJsonModule: true,
          isolatedModules: true,
        },
      },
      null,
      2
    ) + '\n'
  );

  // docker-compose.yml
  await writeFile(
    path.join(targetDir, 'docker-compose.yml'),
    `name: ${sanitizedName}

services:
  postgres:
    image: postgres:16-alpine
    restart: unless-stopped
    ports:
      - "5432:5432"
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: ${dbName}
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 3s
      timeout: 3s
      retries: 20

  redis:
    image: redis:7-alpine
    restart: unless-stopped
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 3s
      timeout: 3s
      retries: 20

  adminer:
    image: adminer
    restart: unless-stopped
    ports:
      - "8080:8080"

volumes:
  pg_data:
  redis_data:
`
  );

  // .gitignore
  await writeFile(
    path.join(targetDir, '.gitignore'),
    `# Dependencies
node_modules/
.pnpm-store/

# Build artifacts
dist/
build/
.next/
out/
.turbo/
coverage/

# Environment files
.env
.env*.local
!.env.example

# Logs & temp
*.log
npm-debug.log*
yarn-debug.log*
pnpm-debug.log*
.DS_Store

# Generated files
docs/openapi.json
`
  );

  // .nvmrc & .npmrc
  await writeFile(path.join(targetDir, '.nvmrc'), '22\n');
  await writeFile(path.join(targetDir, '.npmrc'), 'engine-strict=true\n');

  // scripts/clean.mjs
  await writeFile(
    path.join(targetDir, 'scripts/clean.mjs'),
    `import fs from 'node:fs/promises';
import path from 'node:path';

const dirsToRemove = ['dist', '.turbo', '.next', 'coverage', 'node_modules'];

async function clean(dir) {
  for (const item of dirsToRemove) {
    const target = path.join(dir, item);
    try {
      await fs.rm(target, { recursive: true, force: true });
      console.log('Removed:', target);
    } catch {}
  }
}

await clean(process.cwd());
`
  );

  // 2. Packages Setup
  console.log('📦 Setting up packages/shared...');
  // packages/shared/package.json
  await writeFile(
    path.join(targetDir, 'packages/shared/package.json'),
    JSON.stringify(
      {
        name: `${scope}/shared`,
        version: '0.1.0',
        main: './dist/index.js',
        module: './dist/index.mjs',
        types: './dist/index.d.ts',
        scripts: {
          build: 'tsup src/index.ts --format cjs,esm --dts',
          dev: 'tsup src/index.ts --format cjs,esm --dts --watch',
          lint: 'eslint src/',
          typecheck: 'tsc --noEmit',
          test: 'jest --passWithNoTests',
        },
        dependencies: {
          zod: '^3.23.8',
        },
        devDependencies: {
          '@types/jest': '^30.0.0',
          '@types/node': '^22.0.0',
          jest: '^30.0.0',
          tsup: '^8.0.0',
          typescript: '^5.9.3',
        },
      },
      null,
      2
    ) + '\n'
  );

  await writeFile(
    path.join(targetDir, 'packages/shared/tsconfig.json'),
    JSON.stringify(
      {
        extends: '../../tsconfig.base.json',
        compilerOptions: {
          rootDir: 'src',
          outDir: 'dist',
          declaration: true,
        },
        include: ['src/**/*'],
      },
      null,
      2
    ) + '\n'
  );

  // packages/shared/src/types/error-codes.ts
  await writeFile(
    path.join(targetDir, 'packages/shared/src/types/error-codes.ts'),
    `export enum ErrorCode {
  AUTH_INVALID_CREDENTIALS = 'AUTH_INVALID_CREDENTIALS',
  AUTH_TOKEN_EXPIRED = 'AUTH_TOKEN_EXPIRED',
  AUTH_TOKEN_INVALID = 'AUTH_TOKEN_INVALID',
  AUTH_REFRESH_TOKEN_REUSED = 'AUTH_REFRESH_TOKEN_REUSED',
  AUTH_UNAUTHORIZED = 'AUTH_UNAUTHORIZED',
  AUTH_FORBIDDEN = 'AUTH_FORBIDDEN',
  VALIDATION_FAILED = 'VALIDATION_FAILED',
  INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR',
  RESOURCE_NOT_FOUND = 'RESOURCE_NOT_FOUND',
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ApiError {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}
`
  );

  // packages/shared/src/types/money.ts
  await writeFile(
    path.join(targetDir, 'packages/shared/src/types/money.ts'),
    `import { z } from 'zod';

export const CurrencyEnum = z.enum(['USD', 'EUR', 'GBP', 'NGN', 'ZAR', 'GHS']);
export type Currency = z.infer<typeof CurrencyEnum>;

export const MoneySchema = z.object({
  amountMinor: z.number().int().nonnegative('Amount must be non-negative integer minor units'),
  currency: CurrencyEnum,
});

export type Money = z.infer<typeof MoneySchema>;

export function formatMoney(money: Money, exponent: number = 2): string {
  const major = money.amountMinor / Math.pow(10, exponent);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: money.currency,
  }).format(major);
}
`
  );

  // packages/shared/src/schemas/auth.schema.ts
  await writeFile(
    path.join(targetDir, 'packages/shared/src/schemas/auth.schema.ts'),
    `import { z } from 'zod';

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const RegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(2),
});
export type RegisterInput = z.infer<typeof RegisterSchema>;
`
  );

  // packages/shared/src/index.ts
  await writeFile(
    path.join(targetDir, 'packages/shared/src/index.ts'),
    `export * from './types/error-codes';
export * from './types/money';
export * from './schemas/auth.schema';
`
  );

  // 3. UI Package
  console.log('📦 Setting up packages/ui...');
  await writeFile(
    path.join(targetDir, 'packages/ui/package.json'),
    JSON.stringify(
      {
        name: `${scope}/ui`,
        version: '0.1.0',
        main: './src/index.ts',
        types: './src/index.ts',
        scripts: {
          lint: 'eslint src/',
          typecheck: 'tsc --noEmit',
        },
        dependencies: {
          [`${scope}/shared`]: 'workspace:*',
          clsx: '^2.1.1',
          'tailwind-merge': '^2.5.2',
          'class-variance-authority': '^0.7.0',
          'lucide-react': '^0.446.0',
        },
        devDependencies: {
          '@types/node': '^22.0.0',
          '@types/react': '^19.0.0',
          react: '^19.0.0',
          typescript: '^5.9.3',
        },
      },
      null,
      2
    ) + '\n'
  );

  await writeFile(
    path.join(targetDir, 'packages/ui/tsconfig.json'),
    JSON.stringify(
      {
        extends: '../../tsconfig.base.json',
        compilerOptions: {
          jsx: 'react-jsx',
        },
        include: ['src/**/*'],
      },
      null,
      2
    ) + '\n'
  );

  await writeFile(
    path.join(targetDir, 'packages/ui/src/lib/utils.ts'),
    `import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
`
  );

  await writeFile(
    path.join(targetDir, 'packages/ui/src/components/button.tsx'),
    `import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/90',
        outline: 'border border-input hover:bg-accent hover:text-accent-foreground',
        ghost: 'hover:bg-accent hover:text-accent-foreground',
      },
      size: {
        default: 'h-10 py-2 px-4',
        sm: 'h-9 px-3 rounded-md',
        lg: 'h-11 px-8 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';
`
  );

  await writeFile(
    path.join(targetDir, 'packages/ui/src/index.ts'),
    `export * from './lib/utils';
export * from './components/button';
`
  );

  // 4. Hooks Package
  console.log('📦 Setting up packages/hooks (3-tier data flow)...');
  await writeFile(
    path.join(targetDir, 'packages/hooks/package.json'),
    JSON.stringify(
      {
        name: `${scope}/hooks`,
        version: '0.1.0',
        main: './src/index.ts',
        types: './src/index.ts',
        scripts: {
          lint: 'eslint src/',
          typecheck: 'tsc --noEmit',
          test: 'jest --passWithNoTests',
        },
        dependencies: {
          [`${scope}/shared`]: 'workspace:*',
          '@tanstack/react-query': '^5.59.0',
          react: '^19.0.0',
          'react-dom': '^19.0.0',
        },
        devDependencies: {
          '@types/node': '^22.0.0',
          '@types/react': '^19.0.0',
          jest: '^30.0.0',
          typescript: '^5.9.3',
        },
      },
      null,
      2
    ) + '\n'
  );

  await writeFile(
    path.join(targetDir, 'packages/hooks/tsconfig.json'),
    JSON.stringify(
      {
        extends: '../../tsconfig.base.json',
        compilerOptions: { jsx: 'react-jsx' },
        include: ['src/**/*'],
      },
      null,
      2
    ) + '\n'
  );

  // packages/hooks/src/client.ts
  await writeFile(
    path.join(targetDir, 'packages/hooks/src/client.ts'),
    `let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:${apiPort}/api';

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (inMemoryAccessToken) {
    headers.set('Authorization', \`Bearer \${inMemoryAccessToken}\`);
  }

  const url = endpoint.startsWith('http') ? endpoint : \`\${BASE_URL}\${endpoint}\`;

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include', // sends HttpOnly refresh cookie
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw errorData;
  }

  const body = await res.json();
  return body.data !== undefined ? body.data : body;
}
`
  );

  // packages/hooks/src/QueryProvider.tsx
  await writeFile(
    path.join(targetDir, 'packages/hooks/src/QueryProvider.tsx'),
    `'use client';

import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}
`
  );

  // packages/hooks/src/api/auth.api.ts (mandatory Zod client validation)
  await writeFile(
    path.join(targetDir, 'packages/hooks/src/api/auth.api.ts'),
    `import { LoginSchema, type LoginInput } from '${scope}/shared';
import { apiClient, setAccessToken } from '../client';

export async function login(input: LoginInput) {
  // Validate before network dispatch
  const payload = LoginSchema.parse(input);
  const data = await apiClient<{ accessToken: string; user: any }>('/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function silentRefresh() {
  const data = await apiClient<{ accessToken: string; user: any }>('/v1/auth/refresh', {
    method: 'POST',
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function logout() {
  await apiClient('/v1/auth/logout', { method: 'POST' });
  setAccessToken(null);
}
`
  );

  // packages/hooks/src/hooks/auth.hooks.ts
  await writeFile(
    path.join(targetDir, 'packages/hooks/src/hooks/auth.hooks.ts'),
    `import { useMutation, useQueryClient } from '@tanstack/react-query';
import { login, logout } from '../api/auth.api';

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: login,
    onSuccess: (data) => {
      queryClient.setQueryData(['currentUser'], data.user);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.clear();
    },
  });
}
`
  );

  await writeFile(
    path.join(targetDir, 'packages/hooks/src/index.ts'),
    `export * from './client';
export * from './QueryProvider';
export * from './api/auth.api';
export * from './hooks/auth.hooks';
`
  );

  // 5. Backend App: apps/api
  console.log('📦 Setting up apps/api (NestJS + Prisma + Redis)...');
  await writeFile(
    path.join(targetDir, 'apps/api/package.json'),
    JSON.stringify(
      {
        name: 'api',
        version: '0.1.0',
        scripts: {
          build: 'nest build',
          dev: 'nest start --watch',
          start: 'node dist/main',
          lint: 'eslint src/',
          typecheck: 'tsc --noEmit',
          test: 'jest',
          'test:cov': 'jest --coverage',
          'test:integration': 'jest --config jest.integration.json --runInBand',
          'migrate:dev': 'prisma migrate dev',
          'migrate:deploy': 'prisma migrate deploy',
          studio: 'prisma studio',
          seed: 'tsx prisma/seed.ts',
        },
        dependencies: {
          [`${scope}/shared`]: 'workspace:*',
          '@nestjs/common': '^11.0.0',
          '@nestjs/config': '^4.0.0',
          '@nestjs/core': '^11.0.0',
          '@nestjs/jwt': '^11.0.0',
          '@nestjs/platform-express': '^11.0.0',
          '@nestjs/swagger': '^11.0.0',
          '@prisma/client': '^6.0.0',
          bcryptjs: '^2.4.3',
          'cookie-parser': '^1.4.7',
          ioredis: '^5.4.1',
          'nestjs-zod': '^4.0.0',
          'reflect-metadata': '^0.2.2',
          rxjs: '^7.8.1',
          zod: '^3.23.8',
        },
        devDependencies: {
          '@nestjs/cli': '^11.0.0',
          '@nestjs/testing': '^11.0.0',
          '@types/bcryptjs': '^2.4.6',
          '@types/cookie-parser': '^1.4.8',
          '@types/express': '^5.0.0',
          '@types/jest': '^30.0.0',
          '@types/node': '^22.0.0',
          prisma: '^6.0.0',
          'ts-jest': '^30.0.0',
          tsx: '^4.19.0',
          typescript: '^5.9.3',
        },
      },
      null,
      2
    ) + '\n'
  );

  await writeFile(
    path.join(targetDir, 'apps/api/tsconfig.json'),
    JSON.stringify(
      {
        extends: '../../tsconfig.base.json',
        compilerOptions: {
          emitDecoratorMetadata: true,
          experimentalDecorators: true,
          outDir: './dist',
          rootDir: './src',
        },
        include: ['src/**/*', 'prisma/**/*'],
      },
      null,
      2
    ) + '\n'
  );

  // apps/api/prisma/schema.prisma
  await writeFile(
    path.join(targetDir, 'apps/api/prisma/schema.prisma'),
    `datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  USER
  ADMIN
}

model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String
  name         String
  role         Role     @default(USER)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@map("users")
}
`
  );

  // apps/api/.env.example
  await writeFile(
    path.join(targetDir, 'apps/api/.env.example'),
    `PORT=${apiPort}
NODE_ENV=development
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/${dbName}?schema=public
REDIS_URL=redis://localhost:6379/0
JWT_ACCESS_SECRET=dev-access-secret-32-chars-minimum-here
JWT_REFRESH_SECRET=dev-refresh-secret-32-chars-minimum-here
WEB_APP_URL=http://localhost:${webPort}
ADMIN_APP_URL=http://localhost:${adminPort}
`
  );

  // apps/api/src/main.ts
  await writeFile(
    path.join(targetDir, 'apps/api/src/main.ts'),
    `import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  app.use(cookieParser());
  app.enableCors({
    origin: [
      process.env.WEB_APP_URL ?? 'http://localhost:${webPort}',
      process.env.ADMIN_APP_URL ?? 'http://localhost:${adminPort}',
    ],
    credentials: true,
  });

  const config = new DocumentBuilder()
    .setTitle('${sanitizedName} API')
    .setDescription('${description}')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT ?? ${apiPort};
  await app.listen(port);
  console.log(\`Server listening at http://localhost:\${port}/api/v1\`);
  console.log(\`Swagger docs at http://localhost:\${port}/api/docs\`);
}
bootstrap();
`
  );

  // apps/api/src/app.module.ts
  await writeFile(
    path.join(targetDir, 'apps/api/src/app.module.ts'),
    `import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
  ],
})
export class AppModule {}
`
  );

  // 6. Frontend Apps: apps/web & apps/admin
  console.log('📦 Setting up apps/web & apps/admin (Next.js)...');
  for (const appDir of ['apps/web', 'apps/admin']) {
    const isWeb = appDir === 'apps/web';
    const appPort = isWeb ? webPort : adminPort;
    const appTitle = isWeb ? `${projectName} - Web` : `${projectName} - Admin`;

    await writeFile(
      path.join(targetDir, appDir, 'package.json'),
      JSON.stringify(
        {
          name: isWeb ? 'web' : 'admin',
          version: '0.1.0',
          scripts: {
            dev: `next dev -p ${appPort}`,
            build: 'next build',
            start: `next start -p ${appPort}`,
            lint: 'next lint',
            typecheck: 'tsc --noEmit',
          },
          dependencies: {
            [`${scope}/shared`]: 'workspace:*',
            [`${scope}/ui`]: 'workspace:*',
            [`${scope}/hooks`]: 'workspace:*',
            '@tanstack/react-query': '^5.59.0',
            clsx: '^2.1.1',
            'lucide-react': '^0.446.0',
            next: '^16.0.0',
            react: '^19.0.0',
            'react-dom': '^19.0.0',
            'tailwind-merge': '^2.5.2',
          },
          devDependencies: {
            '@types/node': '^22.0.0',
            '@types/react': '^19.0.0',
            '@types/react-dom': '^19.0.0',
            postcss: '^8.4.47',
            tailwindcss: '^3.4.13',
            typescript: '^5.9.3',
          },
        },
        null,
        2
      ) + '\n'
    );

    await writeFile(
      path.join(targetDir, appDir, 'tsconfig.json'),
      JSON.stringify(
        {
          extends: '../../tsconfig.base.json',
          compilerOptions: {
            jsx: 'preserve',
            plugins: [{ name: 'next' }],
          },
          include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
        },
        null,
        2
      ) + '\n'
    );

    await writeFile(
      path.join(targetDir, appDir, 'src/app/layout.tsx'),
      `import type { Metadata } from 'next';
import { QueryProvider } from '${scope}/hooks';
import './globals.css';

export const metadata: Metadata = {
  title: '${appTitle}',
  description: '${description}',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
`
    );

    await writeFile(
      path.join(targetDir, appDir, 'src/app/page.tsx'),
      `import { Button } from '${scope}/ui';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8 bg-slate-50">
      <div className="max-w-xl text-center space-y-4">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">${appTitle}</h1>
        <p className="text-slate-600">${description}</p>
        <div className="pt-4">
          <Button variant="default">Get Started</Button>
        </div>
      </div>
    </main>
  );
}
`
    );

    await writeFile(
      path.join(targetDir, appDir, 'src/app/globals.css'),
      `@tailwind base;
@tailwind components;
@tailwind utilities;

:root {
  --primary: 222.2 47.4% 11.2%;
  --primary-foreground: 210 40% 98%;
}
`
    );

    await writeFile(
      path.join(targetDir, appDir, 'tailwind.config.ts'),
      `import type { Config } from 'tailwindcss';

export default {
  content: [
    './src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {},
  },
  plugins: [],
} satisfies Config;
`
    );

    await writeFile(
      path.join(targetDir, appDir, 'postcss.config.mjs'),
      `export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
`
    );
  }

  // 7. README.md
  await writeFile(
    path.join(targetDir, 'README.md'),
    `# ${projectName}

> ${description}

An enterprise TypeScript monorepo powered by **Turborepo**, **pnpm**, **NestJS**, and **Next.js**.

## Workspace Structure

\`\`\`
├── apps/
│   ├── api/      # NestJS modular monolith API (/api/v1) + Prisma + Redis
│   ├── web/      # Public/Customer Next.js App Router application
│   └── admin/    # Admin Backoffice Next.js App Router application
├── packages/
│   ├── shared/   # ${scope}/shared: Zod schemas, domain enums, error codes, money utilities
│   ├── ui/       # ${scope}/ui: Design tokens, Tailwind preset, reusable components
│   └── hooks/    # ${scope}/hooks: 3-tier TanStack Query client, client-side validation
└── scripts/      # Automation, database management, and CI smoke probes
\`\`\`

## Getting Started

### 1. Prerequisites
- Node.js >= 22
- pnpm >= 10 (\`npm install -g pnpm\`)
- Docker & Docker Compose

### 2. Install Dependencies
\`\`\`bash
pnpm install
\`\`\`

### 3. Spin up Local Database & Redis
\`\`\`bash
pnpm db:up
\`\`\`

### 4. Configure Environment
\`\`\`bash
cp apps/api/.env.example apps/api/.env
\`\`\`

### 5. Start Development
\`\`\`bash
pnpm dev
\`\`\`

- **API:** http://localhost:${apiPort}/api/v1
- **Swagger Docs:** http://localhost:${apiPort}/api/docs
- **Web App:** http://localhost:${webPort}
- **Admin App:** http://localhost:${adminPort}
- **Database Studio:** \`pnpm db:studio\`
`
  );

  console.log('\n======================================================');
  console.log('✅ Monorepo Scaffolding Complete!');
  console.log('======================================================');
  console.log(`\nNext steps:`);
  console.log(`  cd ${path.relative(process.cwd(), targetDir) || targetDir}`);
  console.log(`  pnpm install`);
  console.log(`  pnpm db:up`);
  console.log(`  cp apps/api/.env.example apps/api/.env`);
  console.log(`  pnpm dev\n`);
}

main().catch((err) => {
  console.error('\n❌ Scaffolding failed:', err);
  process.exit(1);
});
