shader_type spatial;
render_mode diffuse_lambert;
uniform sampler2D ground : source_color,filter_linear_mipmap_anisotropic;
uniform sampler2D ids : filter_nearest;
uniform sampler2D surface : source_color,filter_linear_mipmap;
varying vec3 wp;
varying vec3 wn;
void vertex(){
    wp=VERTEX;
    wn=NORMAL;
}
void fragment(){
    vec2 key=round(texture(ids,UV).rg*255.);
    vec2 tile=vec2(mod(key.x,7.),floor(key.x/7.));
    vec2 coord=wp.xz;
    if(abs(wn.y)<.64)coord=abs(wn.z)>abs(wn.x)?vec2(wp.x,-wp.y):vec2(wp.z,-wp.y);
    vec2 st=coord/max(.8,key.y*.1);
    vec2 gradx=dFdx(st)/vec2(7.,6.),grady=dFdy(st)/vec2(7.,6.);
    // Paired offset patches hide the strongest repetitions in long ash slopes.
    vec2 cell=coord*.2;
    float blend=smoothstep(.35,.65,.5+.25*sin(cell.x+sin(cell.y))+.25*cos(cell.y+.45*cell.x));
    vec2 a=(tile+.0152+fract(st)*.9696)/vec2(7.,6.);
    vec2 b=(tile+.0152+fract(st+vec2(.372,.592))*.9696)/vec2(7.,6.);
    vec3 detail=mix(textureGrad(ground,a,gradx,grady).rgb,textureGrad(ground,b,gradx,grady).rgb,blend);
    vec4 macro=texture(surface,UV);
    vec3 average=max(textureLod(ground,(tile+.5)/vec2(7.,6.),7.).rgb,vec3(.024));
    float d=distance(wp,CAMERA_POSITION_WORLD);
    vec3 shade=mix(detail*clamp(macro.rgb/average,vec3(.63),vec3(1.33)),macro.rgb,.28+.72*smoothstep(45.,160.,d));
    ALBEDO=shade*(OUTPUT_IS_SRGB?.68:.72);
    ALBEDO*=.91+.09*min(1.,wn.y*1.35);
    ALBEDO*=mix(.65,1.,smoothstep(.0,.68,wp.y));
    ROUGHNESS=mix(.32,.94,smoothstep(0.,.8,wp.y));
}
