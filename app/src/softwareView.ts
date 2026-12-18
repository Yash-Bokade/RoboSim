import * as T from "three";

// Some school devices disable WebGL. Rasterize the same orthographic scene on
// the CPU there, keeping the depth and hit-testing consistent with Three.js.
export default function softwareView() {
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d")!;
  const textures = new WeakMap<T.Texture, ImageData>();
  const normal = new T.Matrix3(),
    matrix = new T.Matrix4(),
    light = new T.Vector3(-4, 10, 6).normalize(),
    rim = new T.Vector3(4, 4, -7).normalize();
  const q = new T.Vector3(),
    n = new T.Vector3(),
    rgb = new T.Color();
  let coords = new Float32Array(0);
  return (
    surface: CanvasRenderingContext2D,
    scene: T.Scene,
    camera: T.OrthographicCamera,
    w: number,
    h: number,
  ) => {
    const factor = Math.min(1, 860 / w),
      width = (canvas.width = Math.ceil(w * factor)),
      height = (canvas.height = Math.ceil(h * factor));
    const image = ctx.createImageData(width, height),
      data = image.data,
      depth = new Float32Array(width * height).fill(2);
    scene.updateMatrixWorld(true);
    const projection = new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    scene.traverseVisible((obj) => {
      if (!(obj instanceof T.Mesh) || !obj.material.visible || !obj.material.color) return;
      const m = obj.material,
        geo = obj.geometry,
        attr = geo.attributes,
        p = attr.position;
      if (!attr.normal) return;
      let texture: ImageData | undefined;
      if (m.map?.image?.getContext) {
        texture = textures.get(m.map);
        if (!texture) {
          const img = m.map.image;
          texture = img.getContext("2d").getImageData(0, 0, img.width, img.height) as ImageData;
          textures.set(m.map, texture);
        }
      }
      const color = rgb.copy(m.color).convertLinearToSRGB(),
        emission = m.emissiveIntensity && m.emissive?.getHex() ? m.emissiveIntensity * 0.56 : 0;
      normal.getNormalMatrix(obj.matrixWorld);
      matrix.multiplyMatrices(projection, obj.matrixWorld);
      if (coords.length < p.count * 6) coords = new Float32Array(p.count * 6);
      for (let i = 0; i < p.count; i++) {
        const k = i * 6;
        q.fromBufferAttribute(p, i).applyMatrix4(matrix);
        n.fromBufferAttribute(attr.normal, i).applyNormalMatrix(normal);
        coords[k] = (q.x + 1) * width * 0.5;
        coords[k + 1] = (1 - q.y) * height * 0.5;
        coords[k + 2] = q.z;
        coords[k + 3] = m.isMeshBasicMaterial
          ? 1
          : 0.55 + 0.67 * Math.max(0, light.dot(n)) + 0.4 * Math.max(0, rim.dot(n)) + emission;
        if (texture) {
          coords[k + 4] = attr.uv.getX(i);
          coords[k + 5] = 1 - attr.uv.getY(i);
        }
      }
      const indices = geo.index?.array,
        count = indices?.length || p.count;
      for (let i = 0; i < count; i += 3) {
        const a = (indices ? indices[i] : i) * 6,
          b = (indices ? indices[i + 1] : i + 1) * 6,
          c = (indices ? indices[i + 2] : i + 2) * 6;
        const x = coords[a],
          y = coords[a + 1],
          dx = coords[b] - x,
          dy = coords[b + 1] - y,
          ex = coords[c] - x,
          ey = coords[c + 1] - y,
          area = dx * ey - dy * ex;
        if (area >= -0.04) continue;
        const x0 = Math.max(0, Math.floor(x + Math.min(0, dx, ex))),
          x1 = Math.min(width, x + Math.max(0, dx, ex));
        const y0 = Math.max(0, Math.floor(y + Math.min(0, dy, ey))),
          y1 = Math.min(height, y + Math.max(0, dy, ey));
        for (let row = y0; row < y1; row++)
          for (let col = x0; col < x1; col++) {
            const ox = col + 0.5 - x,
              oy = row + 0.5 - y,
              v = (ox * ey - oy * ex) / area,
              t = (oy * dx - ox * dy) / area,
              u = 1 - v - t;
            if (u < 0 || v < 0 || t < 0) continue;
            const k = row * width + col,
              z = u * coords[a + 2] + v * coords[b + 2] + t * coords[c + 2];
            if (m.depthTest && z > depth[k]) continue;
            const brightness = u * coords[a + 3] + v * coords[b + 3] + t * coords[c + 3];
            let r = color.r * 255,
              g = color.g * 255,
              blue = color.b * 255;
            if (texture) {
              const tx = Math.floor(
                  texture.width * (u * coords[a + 4] + v * coords[b + 4] + t * coords[c + 4]),
                ),
                ty = Math.floor(
                  texture.height * (u * coords[a + 5] + v * coords[b + 5] + t * coords[c + 5]),
                ),
                offset = 4 * (tx + texture.width * ty);
              if (texture.data[offset + 3] < 100) continue;
              r = texture.data[offset];
              g = texture.data[offset + 1];
              blue = texture.data[offset + 2];
            }
            depth[k] = z;
            data[4 * k] = r * brightness;
            data[4 * k + 1] = g * brightness;
            data[4 * k + 2] = blue * brightness;
            data[4 * k + 3] = 255;
          }
      }
    });
    ctx.putImageData(image, 0, 0);
    surface.drawImage(canvas, 0, 0, w, h);
  };
}
