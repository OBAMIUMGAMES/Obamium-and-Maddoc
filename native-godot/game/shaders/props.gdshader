shader_type spatial;
render_mode cull_disabled,diffuse_lambert;
uniform sampler2D atlas : source_color,filter_linear_mipmap;
uniform int mode;
uniform sampler2D relief : filter_linear_mipmap;
uniform sampler2D detail : source_color,filter_linear_mipmap;
varying vec3 world_pos;
void vertex(){
    world_pos=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
    if(mode==1 || mode==2){
        vec3 wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
        VERTEX.x+=sin(TIME*1.4+wp.x*.29+wp.z*.19)*min(.08,max(0.,VERTEX.y)*.035);
    }
}
void fragment(){
    vec3 c=OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb,vec3(2.2));
    bool burned=world_pos.z> -295. && world_pos.x>420.;
    bool dunes=world_pos.z< -1000.;
    vec2 side=vec2(world_pos.x*.77+world_pos.z*.63,-world_pos.y);
    vec2 project=abs((INV_VIEW_MATRIX*vec4(NORMAL,0.)).y)>.66?world_pos.xz:side;
    if(mode==1){
        vec4 sample_color=texture(atlas,UV);
        if(sample_color.a<.32) discard;
        c*=sample_color.rgb;
    }else if(mode==3 || mode==4){
        float slot=floor(UV2.x+.5);
        vec2 cell=vec2(mod(slot,8.),floor(slot/8.));
        vec2 dims=vec2(8.,mode==3?3.:2.);
        vec2 st=mode==3?clamp(UV,.005,.995):clamp(fract(UV),.005,.995);
        vec2 at=(cell+st)/dims;
        vec2 dx=dFdx(UV)/dims,dy=dFdy(UV)/dims;
        vec3 texture_color=textureGrad(atlas,at,dx,dy).rgb;
        vec3 nm=textureGrad(relief,at,dx,dy).rgb;
        c*=texture_color*(.38+.62*nm.b);
        vec3 a=cross(dFdy(VERTEX),NORMAL),b=cross(NORMAL,dFdx(VERTEX));
        vec3 t=a*dx.x+b*dy.x;
        vec3 bit=a*dx.y+b*dy.y;
        float gain=inversesqrt(max(1.e-12,max(dot(t,t),dot(bit,bit))));
        NORMAL=normalize(NORMAL+.84*gain*(t*(2.*nm.x-1.)+bit*(2.*nm.y-1.)));
    }
    if(mode==3 || mode==5 || mode==6){
        float id=mode==6?25.:(burned?7.:(dunes?27.:39.));
        vec2 tile=vec2(mod(id,7.),floor(id/7.));
        vec2 st=project*(mode==6?vec2(2.,.38):vec2(.31));
        float level=clamp(log2(max(1.,distance(world_pos,CAMERA_POSITION_WORLD)*.22)),0.,5.);
        vec3 rock=textureLod(detail,(tile+.05+fract(st)*.9)/vec2(7.,6.),level).rgb;
        if(mode==3){
            vec3 tint=dunes?vec3(1.,.61,.34):(burned?vec3(.39,.34,.33):vec3(.68,.75,.70));
            c=mix(c,rock*(.25+COLOR.r*.68),.52)*tint;
        }
        if(mode==5)c=rock*COLOR.rgb*.77;
        if(mode==6)c=c*(.74+rock.r*2.7)+(burned?rock*.064:vec3(0.));
    }
    ALBEDO=c;
    ROUGHNESS=.9;
}
