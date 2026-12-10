// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: desktop/electron/daemon.ts (DESIGN_CSP)
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in ../../LICENSE-PINE (package root).
// Maestro changes: extracted into the package so the host serves design.html with this exact policy.

/** Policy for the opaque-origin `sandbox="allow-scripts"` artboard frame. No network, nested frames, workers or forms. */
export const DESIGN_CSP = [
	"default-src 'none'",
	"script-src 'self' blob: 'unsafe-eval'",
	"style-src 'self' 'unsafe-inline' blob: data:",
	"img-src data: blob:",
	"font-src 'self' data: blob:",
	"connect-src 'none'",
	"media-src data: blob:",
	"worker-src 'none'",
	"base-uri 'none'",
	"form-action 'none'",
	"frame-src 'none'",
	"object-src 'none'",
].join("; ");
