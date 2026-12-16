shader_type spatial;
render_mode unshaded,blend_add,cull_disabled,depth_draw_never;
uniform sampler2D field : repeat_enable,filter_linear;
varying float seed;
void vertex(){
    seed=MODEL_MATRIX[3].x;
    vec3 scale=vec3(length(MODEL_MATRIX[0].xyz),length(MODEL_MATRIX[1].xyz),1.);
    MODELVIEW_MATRIX=VIEW_MATRIX*mat4(vec4(INV_VIEW_MATRIX[0].xyz*scale.x,0.),vec4(0.,scale.y,0.,0.),INV_VIEW_MATRIX[2],MODEL_MATRIX[3]);
}
void fragment(){
    vec2 uv=UV;
    float n=texture(field,uv*.47+vec2(seed,TIME*.57)).r;
    float v=max(0.,uv.y-abs(uv.x-.5)*1.8+.84*(n-.5));
    ALBEDO=mix(vec3(1.,.092,.006),vec3(1.,.87,.22),smoothstep(.42,.88,v));
    ALPHA=clamp(v*3.,0.,1.)*smoothstep(.0,.13,1.-uv.y);
}
