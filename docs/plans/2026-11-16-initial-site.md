# hari-Notes Initial Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a maintainable Chinese personal knowledge site with a bright blue theme, project list, notes, about page, sample content, and GitHub Pages deployment.

**Architecture:** Astro generates a fully static site from Markdown content collections. Reusable layouts provide shared navigation and styling, while notes/projects remain independent Markdown collections. GitHub Actions builds and publishes `dist/` to GitHub Pages.

**Tech Stack:** Astro 5, TypeScript, Markdown, CSS, GitHub Actions, GitHub Pages.

**Spec:** This plan implements the confirmed requirements from this conversation.

## Global Constraints

- Keep all site source files and dependencies inside `D:\codex-agent\tansuo\hari-notes`.
- Site name: `hari-Notes`.
- Interface language: Chinese (`lang="zh-CN"`).
- Visual direction: bright, clean, blue-leaning.
- First release has no dynamic features.
- Content updates must work through Markdown and Git.
- Use GitHub Pages project URL with base path `/hari-notes/`.

---

### Task 1: Project Scaffold and Styling

**Files:**
- Create: `package.json`, `astro.config.mjs`, `tsconfig.json`, `.gitignore`
- Create: `src/styles/global.css`
- Create: `src/layouts/BaseLayout.astro`
- Create: `src/layouts/MarkdownLayout.astro`
- Create: `src/lib/site.ts`

**Interfaces:**
- Produces: `withBase(path: string): string`, used by layouts and pages for GitHub Pages-safe links.

- [x] **Step 1: Create project metadata and config**
- [x] **Step 2: Add bright blue global styles**
- [x] **Step 3: Add shared HTML, Markdown, and site-path helpers**

### Task 2: Content Collections and Sample Content

**Files:**
- Create: `src/content.config.ts`
- Create: `src/content/notes/*.md`
- Create: `src/content/projects/*.md`

**Interfaces:**
- Produces: `notes` collection fields `title`, `description`, `date`, `tags`.
- Produces: `projects` collection fields `title`, `description`, `status`, `stack`, `links`.

- [x] **Step 1: Define typed notes and projects collections**
- [x] **Step 2: Add representative sample Markdown**

### Task 3: Public Pages

**Files:**
- Create: `src/pages/index.astro`, `src/pages/notes/index.astro`, `src/pages/notes/[slug].astro`
- Create: `src/pages/projects/index.astro`, `src/pages/projects/[slug].astro`
- Create: `src/pages/about.astro`, `src/pages/404.astro`

**Interfaces:**
- Consumes: Astro `getCollection` and `render` APIs.
- Consumes: collection schemas and `withBase` helper.

- [x] **Step 1: Build homepage with latest notes and featured projects**
- [x] **Step 2: Build list and detail pages for notes and projects**
- [x] **Step 3: Build About and Not Found pages**

### Task 4: Maintenance and Deployment

**Files:**
- Create: `README.md`, `.github/workflows/deploy.yml`
- Create: `docs/plans/2026-11-16-initial-site.md`

**Interfaces:**
- Consumes: npm scripts `dev`, `build`, and `preview`.
- Produces: GitHub Pages artifact from `dist/`.

- [x] **Step 1: Add Markdown update workflow documentation**
- [x] **Step 2: Add GitHub Pages build-and-deploy workflow**
- [x] **Step 3: Install dependencies locally inside the project**
- [x] **Step 4: Run production build**
- [x] **Step 5: Inspect generated HTML for core routes and navigation links**
- [x] **Step 6: Initialize independent Git repository and commit the initial site**
