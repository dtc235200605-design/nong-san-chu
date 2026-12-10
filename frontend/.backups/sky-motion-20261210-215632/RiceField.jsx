import React, { useEffect, useRef, useState } from 'react';

const vertexSource = `
  attribute vec2 position;
  varying vec2 uv;
  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
    uv = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5);
  }
`;

const fragmentSource = `
  precision mediump float;
  varying vec2 uv;
  uniform sampler2D photo;
  uniform float time;
  void main() {
    // The hills and foreground rock stay fixed. The mask follows the rice terraces.
    float upperEdge = 0.30 + 0.09 * smoothstep(0.60, 1.0, uv.x);
    float field = smoothstep(upperEdge, upperEdge + 0.07, uv.y)
      * (1.0 - smoothstep(0.57, 0.65, uv.y))
      * smoothstep(0.13, 0.38, uv.x);
    float grass = smoothstep(0.91, 0.98, uv.x)
      * smoothstep(0.43, 0.50, uv.y) * (1.0 - smoothstep(0.60, 0.65, uv.y));
    float strength = max(field, grass);

    // Increasing time moves the crests from right to left across each terrace.
    float phase = 34.0 * uv.x + 12.0 * uv.y + 3.6 * time;
    float gust = sin(phase) + 0.45 * sin(phase * 1.71 - 13.0 * uv.y);
    vec2 bend = vec2(0.008 * gust, 0.003 * sin(phase + 0.6)) * strength;
    vec3 color = texture2D(photo, uv + bend).rgb;
    color *= 1.0 + 0.11 * strength * sin(phase - 0.4);
    gl_FragColor = vec4(color, 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function createLandscapeRenderer(canvas, photo) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.useProgram(program);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const time = gl.getUniformLocation(program, 'time');

  return {
    draw(seconds) {
      gl.uniform1f(time, seconds);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

export default function RiceField({ playing }) {
  const photoRef = useRef(null);
  const canvasRef = useRef(null);
  const renderer = useRef(null);
  const elapsed = useRef(0);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const photo = photoRef.current;
    const canvas = canvasRef.current;
    function load() {
      renderer.current = createLandscapeRenderer(canvas, photo);
      setReady(Boolean(renderer.current));
    }
    if (photo.complete && photo.naturalWidth) load();
    else photo.addEventListener('load', load, { once: true });
    return () => {
      photo.removeEventListener('load', load);
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    if (!playing || !ready) return;
    let frame;
    let previous;
    function tick(now) {
      if (renderer.current && (previous === undefined || now - previous >= 32)) {
        if (previous !== undefined) elapsed.current += Math.min(now - previous, 90) / 1000;
        renderer.current.draw(elapsed.current);
        previous = now;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, ready]);

  return <div className="rice-field">
    <img ref={photoRef} src="/images/hero-landscape.webp" alt="" fetchPriority="high" decoding="async" />
    <canvas ref={canvasRef} width="1120" height="630" />
  </div>;
}
