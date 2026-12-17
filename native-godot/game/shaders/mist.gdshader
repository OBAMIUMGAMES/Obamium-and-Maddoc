shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
uniform sampler2D field : repeat_enable,filter_linear;
varying float seed;
void vertex(){
    seed=MODEL_MATRIX[3].x;
    vec3 size=vec3(length(MODEL_MATRIX[0].xyz),length(MODEL_MATRIX[1].xyz),1.);
    MODELVIEW_MATRIX=VIEW_MATRIX*mat4(vec4(INV_VIEW_MATRIX[0].xyz*size.x,0.),vec4(0.,size.y,0.,0.),INV_VIEW_MATRIX[2],MODEL_MATRIX[3]);
}
void fragment(){
    vec2 c=UV-.5;
    float n=texture(field,UV*.37+vec2(TIME*.021+seed,TIME*.11)).r;
    float shape=1.-smoothstep(.05,.46,length(c)+.21*(.5-n));
    ALBEDO=vec3(.78,.93,.99);
    ALPHA=shape*smoothstep(.15,.83,n)*.65;
}
