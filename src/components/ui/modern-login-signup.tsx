"use client";

import { Eye, EyeOff, KeyRound, Mail } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { LogoMark } from "@/components/osint/brand";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/ui/coin-icon";
import { Input } from "@/components/ui/input";
import { SIGNUP_BONUS_COINS } from "@/lib/auth/account";
import { cn } from "@/lib/utils";

type ThreeVector2 = { set: (x: number, y: number) => void };
type ThreeVector3 = unknown;
type ThreeRenderer = {
  setPixelRatio: (ratio: number) => void;
  setSize: (width: number, height: number) => void;
  render: (scene: unknown, camera: unknown) => void;
  dispose: () => void;
};
type ThreeDisposable = { dispose: () => void };
type ThreeNamespace = {
  WebGLRenderer: new (opts: {
    canvas: HTMLCanvasElement;
    alpha: boolean;
    antialias: boolean;
  }) => ThreeRenderer;
  Scene: new () => { add: (obj: unknown) => void };
  OrthographicCamera: new (
    left: number,
    right: number,
    top: number,
    bottom: number,
    near: number,
    far: number,
  ) => unknown;
  Vector2: new (x: number, y: number) => ThreeVector2;
  Vector3: new (x: number, y: number, z: number) => ThreeVector3;
  ShaderMaterial: new (params: Record<string, unknown>) => ThreeDisposable;
  PlaneGeometry: new (w: number, h: number) => ThreeDisposable;
  Mesh: new (geometry: ThreeDisposable, material: ThreeDisposable) => unknown;
  GLSL3: unknown;
  CustomBlending: unknown;
  SrcAlphaFactor: unknown;
  OneFactor: unknown;
};

function isThreeNamespace(value: unknown): value is ThreeNamespace {
  return (
    typeof value === "object" &&
    value !== null &&
    "WebGLRenderer" in value &&
    "Scene" in value &&
    "OrthographicCamera" in value &&
    "Vector2" in value &&
    "Vector3" in value &&
    "ShaderMaterial" in value &&
    "PlaneGeometry" in value &&
    "Mesh" in value
  );
}

function getWindowThree(): ThreeNamespace | null {
  if (typeof window === "undefined") return null;
  const candidate: unknown = Reflect.get(window, "THREE");
  return isThreeNamespace(candidate) ? candidate : null;
}

/** Resolves a CSS color token (including oklch) to normalized [r, g, b] for WebGL uniforms. */
function readCssColorRgb(varName: string, fallback: [number, number, number]): [number, number, number] {
  if (typeof document === "undefined") return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  if (raw === "") return fallback;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return fallback;
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const pixel = ctx.getImageData(0, 0, 1, 1).data;
  const r = (pixel[0] ?? 255) / 255;
  const g = (pixel[1] ?? 255) / 255;
  const b = (pixel[2] ?? 255) / 255;
  return [r, g, b];
}

function readThemeDotPalette(): Array<[number, number, number]> {
  const primary = readCssColorRgb("--primary", [0.3, 0.82, 0.92]);
  const cyan = readCssColorRgb("--brand-cyan", [0.3, 0.82, 0.92]);
  return [primary, primary, cyan, cyan, primary, cyan];
}

/**
 * Full-viewport WebGL dot matrix canvas and vignette over the app backdrop in the fixed dark cyan theme.
 */
export function AuthDotBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let active = true;
    let renderer: ThreeRenderer | null = null;
    let geometry: ThreeDisposable | null = null;
    let material: ThreeDisposable | null = null;
    let animationId = 0;
    let detachResize: (() => void) | null = null;

    const initThree = (THREE: ThreeNamespace) => {
      const canvas = canvasRef.current;
      if (canvas === null || !active) return;

      try {
        renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      } catch {
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const palette = readThemeDotPalette();
      const colorVectors = palette.map(([r, g, b]) => new THREE.Vector3(r, g, b));

      const uniforms = {
        u_time: { value: 0 },
        u_resolution: { value: new THREE.Vector2(window.innerWidth * 2, window.innerHeight * 2) },
        u_opacities: { value: [0.22, 0.28, 0.34, 0.45, 0.5, 0.55, 0.7, 0.78, 0.85, 0.95] },
        u_colors: { value: colorVectors },
        u_total_size: { value: 22.0 },
        u_dot_size: { value: 5.5 },
        u_reverse: { value: 0 },
      };

      material = new THREE.ShaderMaterial({
        vertexShader: `
          precision mediump float;
          uniform vec2 u_resolution;
          out vec2 fragCoord;
          void main() {
            gl_Position = vec4(position, 1.0);
            fragCoord = (position.xy + 1.0) * 0.5 * u_resolution;
            fragCoord.y = u_resolution.y - fragCoord.y;
          }
        `,
        fragmentShader: `
          precision mediump float;
          in vec2 fragCoord;

          uniform float u_time;
          uniform float u_opacities[10];
          uniform vec3 u_colors[6];
          uniform float u_total_size;
          uniform float u_dot_size;
          uniform vec2 u_resolution;
          uniform int u_reverse;

          out vec4 fragColor;

          float PHI = 1.61803398874989484820459;
          float random(vec2 xy) {
            return fract(tan(distance(xy * PHI, xy) * 0.5) * xy.x);
          }

          void main() {
            vec2 st = fragCoord.xy;
            st.x -= abs(floor((mod(u_resolution.x, u_total_size) - u_dot_size) * 0.5));
            st.y -= abs(floor((mod(u_resolution.y, u_total_size) - u_dot_size) * 0.5));

            float opacity = step(0.0, st.x) * step(0.0, st.y);
            vec2 st2 = floor(st / u_total_size);

            float frequency = 5.0;
            float show_offset = random(st2);
            float rand = random(st2 * floor((u_time / frequency) + show_offset + frequency));
            int opacityIdx = clamp(int(rand * 10.0), 0, 9);
            int colorIdx = clamp(int(show_offset * 6.0), 0, 5);

            opacity *= u_opacities[opacityIdx];
            opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.x / u_total_size));
            opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.y / u_total_size));

            vec3 color = u_colors[colorIdx];

            float animation_speed_factor = 3.0;
            vec2 center_grid = u_resolution / 2.0 / u_total_size;
            float dist_from_center = distance(center_grid, st2);
            float timing_offset_intro = dist_from_center * 0.01 + (random(st2) * 0.15);

            opacity *= step(timing_offset_intro, u_time * animation_speed_factor);
            opacity *= clamp((1.0 - step(timing_offset_intro + 0.1, u_time * animation_speed_factor)) * 1.25, 1.0, 1.25);

            fragColor = vec4(color, opacity);
            fragColor.rgb *= fragColor.a;
          }
        `,
        uniforms,
        glslVersion: THREE.GLSL3,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        transparent: true,
      });

      geometry = new THREE.PlaneGeometry(2, 2);
      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);

      const startTime = performance.now();
      const animate = () => {
        if (!active || renderer === null) return;
        animationId = window.requestAnimationFrame(animate);
        uniforms.u_time.value = (performance.now() - startTime) / 1000.0;
        renderer.render(scene, camera);
      };
      animate();

      const handleResize = () => {
        if (renderer === null) return;
        renderer.setSize(window.innerWidth, window.innerHeight);
        uniforms.u_resolution.value.set(window.innerWidth * 2, window.innerHeight * 2);
      };
      window.addEventListener("resize", handleResize);
      detachResize = () => window.removeEventListener("resize", handleResize);
    };

    const existing = getWindowThree();
    if (existing !== null) {
      initThree(existing);
    } else {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js";
      script.async = true;
      script.addEventListener(
        "load",
        () => {
          const loaded = getWindowThree();
          if (loaded !== null) initThree(loaded);
        },
        { once: true },
      );
      document.head.appendChild(script);
    }

    return () => {
      active = false;
      if (detachResize !== null) detachResize();
      if (animationId !== 0) window.cancelAnimationFrame(animationId);
      if (renderer !== null) renderer.dispose();
      if (geometry !== null) geometry.dispose();
      if (material !== null) material.dispose();
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-35" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,color-mix(in_oklab,var(--background)_40%,transparent)_100%)]" />
    </div>
  );
}

export function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.02v3.14C3.03 21.17 7.19 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.04A7.18 7.18 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.02A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.02 5.18l4.01-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.19 0 3.03 2.83 1.02 6.82l4.01 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
      />
    </svg>
  );
}

export function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="size-4 shrink-0" aria-hidden>
      <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.699-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.831.092-.646.35-1.086.636-1.336-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0 1 12 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.379.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.577.688.48C19.138 20.161 22 16.416 22 12c0-5.523-4.477-10-10-10Z" />
    </svg>
  );
}

export type AuthMode = "signin" | "signup" | "forgot";

export type ModernLoginSignupProps = {
  mode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  name?: string;
  onNameChange?: (value: string) => void;
  email?: string;
  onEmailChange?: (value: string) => void;
  password?: string;
  onPasswordChange?: (value: string) => void;
  confirmPassword?: string;
  onConfirmPasswordChange?: (value: string) => void;
  onSubmit?: (event: FormEvent) => void;
  onGoogle?: () => void;
  onGitHub?: () => void;
  submitting?: boolean;
  oauthBusy?: "google" | "github" | null;
  error?: string | null;
  info?: string | null;
  footer?: ReactNode;
};

export function ModernLoginSignup({
  mode: controlledMode,
  onModeChange,
  name: controlledName,
  onNameChange,
  email: controlledEmail,
  onEmailChange,
  password: controlledPassword,
  onPasswordChange,
  confirmPassword: controlledConfirmPassword,
  onConfirmPasswordChange,
  onSubmit,
  onGoogle,
  onGitHub,
  submitting = false,
  oauthBusy = null,
  error = null,
  info = null,
  footer,
}: ModernLoginSignupProps) {
  const [internalMode, setInternalMode] = useState<AuthMode>("signin");
  const [internalName, setInternalName] = useState("");
  const [internalEmail, setInternalEmail] = useState("");
  const [internalPassword, setInternalPassword] = useState("");
  const [internalConfirmPassword, setInternalConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const mode = controlledMode ?? internalMode;
  const setMode = (next: AuthMode) => {
    setInternalMode(next);
    onModeChange?.(next);
  };

  const name = controlledName ?? internalName;
  const setName = onNameChange ?? setInternalName;
  const email = controlledEmail ?? internalEmail;
  const setEmail = onEmailChange ?? setInternalEmail;
  const password = controlledPassword ?? internalPassword;
  const setPassword = onPasswordChange ?? setInternalPassword;
  const confirmPassword = controlledConfirmPassword ?? internalConfirmPassword;
  const setConfirmPassword = onConfirmPasswordChange ?? setInternalConfirmPassword;

  const handleFormSubmit = (event: FormEvent) => {
    if (onSubmit !== undefined) {
      onSubmit(event);
      return;
    }
    event.preventDefault();
  };

  return (
    <div className="relative flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-12 sm:px-6">
      <AuthDotBackdrop />

      <div className="glass-strong relative z-10 w-full max-w-md p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <LogoMark className="size-11" />
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 py-1 text-xs font-medium text-warning">
            <CoinIcon className="w-4 text-[10px]" />
            {SIGNUP_BONUS_COINS} free coins on sign up
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-foreground">
            {mode === "signup"
              ? "Create your account"
              : mode === "forgot"
                ? "Reset your password"
                : "Sign in to N1LUX OSINT"}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {mode === "signup"
              ? "1 coin per lookup · +5 free daily bonus coins."
              : mode === "forgot"
                ? "We'll email you a secure link to choose a new password."
                : "Access your profile, coin balance, and daily bonus."}
          </p>
        </div>

        {mode !== "forgot" && (
          <div
            className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-glass-border bg-glass p-1"
            role="tablist"
            aria-label="Authentication mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => setMode("signin")}
              className={cn(
                "cursor-pointer rounded-lg py-2 text-sm font-medium transition-colors",
                mode === "signin"
                  ? "bg-gradient-brand text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => setMode("signup")}
              className={cn(
                "cursor-pointer rounded-lg py-2 text-sm font-medium transition-colors",
                mode === "signup"
                  ? "bg-gradient-brand text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Sign up
            </button>
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          noValidate
          className={cn("grid gap-4", mode === "forgot" ? "mt-6" : "mt-5")}
        >
          {mode === "signup" && (
            <div className="grid gap-1.5">
              <label htmlFor="auth-name" className="text-sm font-medium text-foreground">
                Name
              </label>
              <Input
                id="auth-name"
                type="text"
                autoComplete="name"
                maxLength={60}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your display name"
                className="h-11 rounded-xl bg-glass"
                required
              />
            </div>
          )}

          <div className="grid gap-1.5">
            <label htmlFor="auth-email" className="text-sm font-medium text-foreground">
              Email
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className="h-11 rounded-xl bg-glass pl-9"
                required
              />
            </div>
          </div>

          {mode !== "forgot" && (
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="text-sm font-medium text-foreground">
                  Password
                </label>
                {mode === "signin" && (
                  <button
                    type="button"
                    onClick={() => setMode("forgot")}
                    className="cursor-pointer text-xs text-primary underline-offset-4 hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 6 characters"
                  className="h-11 rounded-xl bg-glass pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === "signup" && (
            <div className="grid gap-1.5">
              <label htmlFor="auth-confirm-password" className="text-sm font-medium text-foreground">
                Confirm password
              </label>
              <Input
                id="auth-confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Re-enter password"
                className="h-11 rounded-xl bg-glass"
                required
              />
            </div>
          )}

          {error !== null && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {error}
            </p>
          )}

          {info !== null && (
            <p
              role="status"
              className="rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-xs text-foreground"
            >
              {info}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting || oauthBusy !== null}
            className="h-11 w-full rounded-xl bg-gradient-brand text-primary-foreground"
          >
            <KeyRound aria-hidden />
            {submitting
              ? "Please wait..."
              : mode === "signup"
                ? `Create account (+${SIGNUP_BONUS_COINS} coins)`
                : mode === "forgot"
                  ? "Send reset link"
                  : "Sign in"}
          </Button>
        </form>

        {mode !== "forgot" && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-glass-border" />
              <span>or</span>
              <span className="h-px flex-1 bg-glass-border" />
            </div>

            <div className="grid gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={oauthBusy !== null || submitting}
                onClick={onGoogle}
                className="h-11 w-full rounded-xl border-glass-border bg-glass text-foreground hover:bg-accent"
              >
                <GoogleMark />
                {oauthBusy === "google"
                  ? "Connecting to Google..."
                  : mode === "signup"
                    ? "Sign up with Google"
                    : "Continue with Google"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={oauthBusy !== null || submitting}
                onClick={onGitHub}
                className="h-11 w-full rounded-xl border-glass-border bg-glass text-foreground hover:bg-accent"
              >
                <GitHubMark />
                {oauthBusy === "github"
                  ? "Connecting to GitHub..."
                  : mode === "signup"
                    ? "Sign up with GitHub"
                    : "Continue with GitHub"}
              </Button>
            </div>
          </>
        )}

        {mode === "forgot" && (
          <button
            type="button"
            onClick={() => setMode("signin")}
            className="mt-4 block w-full cursor-pointer text-center text-xs text-muted-foreground hover:text-foreground"
          >
            Back to sign in
          </button>
        )}

        {footer !== undefined && <div className="mt-5">{footer}</div>}
      </div>
    </div>
  );
}

export default ModernLoginSignup;
