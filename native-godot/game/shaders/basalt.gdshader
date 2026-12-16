shader_type spatial;
render_mode cull_disabled, diffuse_lambert;
uniform sampler2D stone : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D relief : filter_linear_mipmap_anisotropic;
uniform float layer_scale[8];
varying float height;
varying vec3 world_pos;
void vertex(){
    world_pos = (MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
    height = world_pos.y;
}
void fragment(){
    vec3 tint = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb,vec3(2.2));
    int layer = int(round(COLOR.a*255.));
    vec3 glow=vec3(0.);
    if (layer<8){
        vec2 st=UV*layer_scale[layer];
        vec2 cell=vec2(float(layer%4),float(layer/4));
        vec2 unit=vec2(0.25,0.5);
        vec2 uv=(cell+0.0078125+fract(st)*0.984375)*unit;
        vec2 dx=dFdx(st)*unit,dy=dFdy(st)*unit;
        vec3 base=textureGrad(stone,uv,dx,dy).rgb;
        if(layer<2){
            vec2 large=st*0.21+vec2(.37);
            vec3 macro=textureGrad(stone,(cell+.008+fract(large)*.984)*unit,dx*.21,dy*.21).rgb;
            float mean = OUTPUT_IS_SRGB ? .31 : .085;
            base*=mix(1.,clamp(dot(macro,vec3(.3,.55,.15))/mean,.58,1.58),.48);
        }
        tint*=base;
        vec3 nm=textureGrad(relief,uv,dx,dy).rgb*2.-1.;
        vec3 dp1=dFdx(VERTEX),dp2=dFdy(VERTEX);
        vec3 a=cross(dp2,NORMAL),b=cross(NORMAL,dp1);
        vec3 t=a*dx.x*4.+b*dy.x*4.;
        vec3 q=a*dx.y*2.+b*dy.y*2.;
        float strength=inversesqrt(max(max(dot(q,q),dot(t,t)),0.00000000001));
        NORMAL=normalize(NORMAL*max(nm.z,.4)+(t*nm.x+q*nm.y)*strength*.75);
    }else if(layer==255){
        glow=tint*(1.9+.16*sin(TIME*5.5+world_pos.x));
        tint=vec3(.02);
    }
    ALBEDO=tint;
    ROUGHNESS=.86;
    EMISSION=glow+vec3(1.,.112,.018)*max(0.,1.-abs(height-5.)/8.)*.38;
}
