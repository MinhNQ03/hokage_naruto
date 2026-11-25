#ifdef GL_ES
precision mediump float;
#endif
varying vec4 v_fragmentColor;
varying vec2 v_texCoord;
uniform sampler2D CC_Texture0;
// J409: băng cho thân ninja. Giữ sáng/tối + một phần màu gốc (tóc, mắt), đẩy về xanh băng,
// thêm viền sáng ở vùng sáng và vài điểm lấp lánh sương giá (cố định, không cần uniform thời gian).
void main() {
    vec4 c = texture2D(CC_Texture0, v_texCoord);
    float a = c.a;
    if (a < 0.004) { gl_FragColor = vec4(0.0); return; }
    vec3 rgb = c.rgb / a;
    float l = dot(rgb, vec3(0.299, 0.587, 0.114));
    vec3 ice = mix(vec3(0.16, 0.36, 0.66), vec3(0.86, 0.96, 1.0), smoothstep(0.05, 0.95, l));
    vec3 col = mix(rgb, ice, 0.62);
    col += vec3(0.10, 0.18, 0.22) * smoothstep(0.55, 1.0, l);
    vec2 g = floor(v_texCoord * 520.0);
    float h = fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453);
    col += vec3(0.55, 0.65, 0.7) * step(0.992, h) * step(0.35, l);
    col = clamp(col, 0.0, 1.0);
    gl_FragColor = vec4(col * a, a) * v_fragmentColor;
}
