'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { PALETTES } from '@/constants/palettes';
import { FRAGMENT_SHADER_SOURCE, VERTEX_SHADER_SOURCE } from '@/shaders/fractalShaders';
import type { ComplexPoint, FractalMode, ViewportState } from '@/types/fractal';
import { MAX_ITER_LIMIT, splitDouble } from '@/utils/doubleSingle';

export interface FractalRenderConfig {
  mode: FractalMode;
  maxIter: number;
  paletteIndex: number;
  juliaC: ComplexPoint;
}

interface UseWebGLFractalOptions {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  viewportRef: RefObject<ViewportState>;
  dirtyRef: RefObject<boolean>;
  renderConfigRef: RefObject<FractalRenderConfig>;
  layoutTrigger?: unknown;
}

interface UseWebGLFractalResult {
  webglError: string | null;
  requestRender: () => void;
}

interface GLResources {
  program: WebGLProgram;
  buffer: WebGLBuffer;
  uniforms: {
    resolution: WebGLUniformLocation | null;
    centerRe: WebGLUniformLocation | null;
    centerIm: WebGLUniformLocation | null;
    pixelSize: WebGLUniformLocation | null;
    juliaRe: WebGLUniformLocation | null;
    juliaIm: WebGLUniformLocation | null;
    mode: WebGLUniformLocation | null;
    maxIter: WebGLUniformLocation | null;
    one: WebGLUniformLocation | null;
    palA: WebGLUniformLocation | null;
    palB: WebGLUniformLocation | null;
    palC: WebGLUniformLocation | null;
    palD: WebGLUniformLocation | null;
  };
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create WebGL shader');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createGLResources(gl: WebGLRenderingContext): GLResources {
  const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vertexShader);
    gl.deleteShader(fragmentShader);
    throw new Error('Failed to create WebGL program');
  }

  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) || 'Unknown program link error';
    gl.deleteProgram(program);
    throw new Error(info);
  }

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    throw new Error('Failed to create WebGL vertex buffer');
  }

  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([
      -1, -1,
       1, -1,
      -1,  1,
      -1,  1,
       1, -1,
       1,  1,
    ]),
    gl.STATIC_DRAW,
  );

  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  return {
    program,
    buffer,
    uniforms: {
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      centerRe: gl.getUniformLocation(program, 'u_centerRe'),
      centerIm: gl.getUniformLocation(program, 'u_centerIm'),
      pixelSize: gl.getUniformLocation(program, 'u_pixelSize'),
      juliaRe: gl.getUniformLocation(program, 'u_juliaRe'),
      juliaIm: gl.getUniformLocation(program, 'u_juliaIm'),
      mode: gl.getUniformLocation(program, 'u_mode'),
      maxIter: gl.getUniformLocation(program, 'u_maxIter'),
      one: gl.getUniformLocation(program, 'u_one'),
      palA: gl.getUniformLocation(program, 'u_palA'),
      palB: gl.getUniformLocation(program, 'u_palB'),
      palC: gl.getUniformLocation(program, 'u_palC'),
      palD: gl.getUniformLocation(program, 'u_palD'),
    },
  };
}

export function useWebGLFractal({
  canvasRef,
  viewportRef,
  dirtyRef,
  renderConfigRef,
  layoutTrigger,
}: UseWebGLFractalOptions): UseWebGLFractalResult {
  const [webglError, setWebglError] = useState<string | null>(null);
  const syncSizeCallbackRef = useRef<(() => void) | null>(null);

  const requestRender = useCallback(() => {
    dirtyRef.current = true;
  }, [dirtyRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const contextOptions: WebGLContextAttributes = {
      preserveDrawingBuffer: true,
      antialias: false,
      powerPreference: 'high-performance',
    };

    const gl =
      (canvas.getContext('webgl2', contextOptions) as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl', contextOptions) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', contextOptions) as WebGLRenderingContext | null);

    if (!gl) {
      setWebglError('お使いのブラウザまたはGPU環境では WebGL が利用できません。');
      return;
    }

    let resources: GLResources | null = null;
    let contextLost = false;
    let rafId = 0;

    const initResources = () => {
      try {
        resources = createGLResources(gl);
        setWebglError(null);
        dirtyRef.current = true;
      } catch (err) {
        const message = err instanceof Error ? err.message : 'WebGL initialization failed';
        setWebglError(`WebGL シェーダーの初期化に失敗しました: ${message}`);
      }
    };

    const drawFrame = () => {
      if (contextLost || !resources) {
        return;
      }

      const width = canvas.width;
      const height = canvas.height;
      if (width <= 0 || height <= 0) {
        return;
      }

      dirtyRef.current = false;

      const viewport = viewportRef.current;
      const config = renderConfigRef.current;
      const palette = PALETTES[config.paletteIndex] ?? PALETTES[0];

      const [cReHi, cReLo] = splitDouble(viewport.centerRe);
      const [cImHi, cImLo] = splitDouble(viewport.centerIm);
      const pixelSize = (2.0 * viewport.scale) / height;
      const [psHi, psLo] = splitDouble(pixelSize);
      const [jReHi, jReLo] = splitDouble(config.juliaC.re);
      const [jImHi, jImLo] = splitDouble(config.juliaC.im);

      const { program, uniforms } = resources;
      gl.useProgram(program);
      gl.viewport(0, 0, width, height);

      gl.uniform2f(uniforms.resolution, width, height);
      gl.uniform2f(uniforms.centerRe, cReHi, cReLo);
      gl.uniform2f(uniforms.centerIm, cImHi, cImLo);
      gl.uniform2f(uniforms.pixelSize, psHi, psLo);
      gl.uniform2f(uniforms.juliaRe, jReHi, jReLo);
      gl.uniform2f(uniforms.juliaIm, jImHi, jImLo);
      gl.uniform1i(uniforms.mode, config.mode === 'julia' ? 1 : 0);
      gl.uniform1i(
        uniforms.maxIter,
        Math.min(MAX_ITER_LIMIT, Math.max(10, Math.round(config.maxIter))),
      );
      gl.uniform1f(uniforms.one, 1.0);

      gl.uniform3f(uniforms.palA, palette.a[0], palette.a[1], palette.a[2]);
      gl.uniform3f(uniforms.palB, palette.b[0], palette.b[1], palette.b[2]);
      gl.uniform3f(uniforms.palC, palette.c[0], palette.c[1], palette.c[2]);
      gl.uniform3f(uniforms.palD, palette.d[0], palette.d[1], palette.d[2]);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(1, Math.round(rect.width * dpr));
      const targetHeight = Math.max(1, Math.round(rect.height * dpr));

      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        gl.viewport(0, 0, targetWidth, targetHeight);
        dirtyRef.current = true;
        drawFrame();
      }
    };
    syncSizeCallbackRef.current = syncCanvasSize;

    initResources();
    syncCanvasSize();

    const resizeObserver = new ResizeObserver(() => {
      syncCanvasSize();
    });
    resizeObserver.observe(canvas);

    const handleWindowResize = () => {
      syncCanvasSize();
    };
    window.addEventListener('resize', handleWindowResize);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      resources = null;
      setWebglError('WebGL コンテキストが失われました。自動的に復帰しない場合はページを再読み込みしてください。');
    };

    const handleContextRestored = () => {
      contextLost = false;
      initResources();
      syncCanvasSize();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const renderFrame = () => {
      rafId = window.requestAnimationFrame(renderFrame);

      if (!dirtyRef.current) {
        return;
      }

      drawFrame();
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      syncSizeCallbackRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleWindowResize);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      if (resources) {
        gl.deleteBuffer(resources.buffer);
        gl.deleteProgram(resources.program);
        resources = null;
      }
    };
  }, [canvasRef, dirtyRef, renderConfigRef, viewportRef]);

  useEffect(() => {
    syncSizeCallbackRef.current?.();
    dirtyRef.current = true;
    const rafId = window.requestAnimationFrame(() => {
      syncSizeCallbackRef.current?.();
      dirtyRef.current = true;
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [dirtyRef, layoutTrigger]);

  return { webglError, requestRender };
}
