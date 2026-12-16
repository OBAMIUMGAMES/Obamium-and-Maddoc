shader_type spatial;
render_mode cull_disabled,diffuse_lambert;
uniform sampler2D atlas : source_color,filter_linear_mipmap;
uniform int mode;
void vertex(){
    if(mode==1 || mode==2){
        vec3 wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
        VERTEX.x+=sin(TIME*1.4+wp.x*.29+wp.z*.19)*min(.08,max(0.,VERTEX.y)*.035);
    }
}
void fragment(){
    vec3 c=OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb,vec3(2.2));
    if(mode==1){
        vec4 sample_color=texture(atlas,UV);
        if(sample_color.a<.42) discard;
        c*=sample_color.rgb;
    }else if(mode==3 || mode==4){
        vec2 cell=vec2(mod(UV2.x,8.),floor(UV2.x/8.));
        vec2 st=mode==3?clamp(UV,.005,.995):clamp(fract(UV),.005,.995);
        vec3 rock=texture(atlas,(cell+st)/vec2(8.,mode==3?3.:2.)).rgb;
        c*=rock;
    }
    ALBEDO=c;
    ROUGHNESS=.9;
}
