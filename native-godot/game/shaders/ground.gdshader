shader_type spatial;
render_mode diffuse_lambert;
uniform sampler2D ground : source_color,filter_linear_mipmap;
uniform sampler2D ids : filter_nearest;
uniform sampler2D surface : source_color,filter_linear_mipmap;
uniform sampler2D field : repeat_enable,filter_linear_mipmap;
varying highp vec3 wp;
varying vec3 wn;
void vertex(){
    wp=VERTEX;
    wn=NORMAL;
}
// The continuous island colour controls the biome. Sample the tile for relative
// relief only, so changing a material ID never creates a square colour boundary.
void fragment(){
    vec2 grid=wp.xz;
    float broad=texture(field,grid*.0051).r;
    float grain=texture(field,grid*.039+vec2(broad*.09)).r;
    float dry=smoothstep(985.,1140.,-wp.z);
    float ash=smoothstep(-359.,-208.,wp.z)*smoothstep(390.,565.,wp.x);
    float cliff=1.-smoothstep(.54,.91,wn.y);
    float coast=1.-smoothstep(.3,4.,wp.y);
    vec2 key=round(texture(ids,UV+vec2(grain-.5,broad-.5)*vec2(.0013,.0009)).rg*255.);
    float id=key.x;
    float span=max(.95,key.y*.1);
    if(cliff>.45){id=dry>.5?27.:(ash>.5?7.:39.);span=5.8;}
    if(ash>.55 && coast>.6){id=34.;span=2.3;}
    vec2 tile=vec2(mod(id,7.),floor(id/7.));
    vec2 coord=grid+vec2(.54,.71)*wp.y*cliff;
    vec2 st=(coord+vec2(.38*broad,.22*grain))/span;
    float dist=distance(wp,CAMERA_POSITION_WORLD);
    float lod=clamp(log2(max(1.,.76*dist/span)),0.,5.);
    float margin=max(.016,.00195*exp2(lod));
    vec2 at=(tile+margin+fract(st)*(1.-2.*margin))/vec2(7.,6.);
    vec3 detail=textureLod(ground,at,lod).rgb;
    float value=dot(detail,vec3(.3,.57,.13));
    vec3 avg=textureLod(ground,(tile+.5)/vec2(7.,6.),6.).rgb;
    float ratio=clamp(value/max(.012,dot(avg,vec3(.3,.57,.13))),.24,2.1);
    float near_weight=1.-smoothstep(30.,114.,distance(wp,CAMERA_POSITION_WORLD));
    vec3 base=texture(surface,UV).rgb;
    if(!OUTPUT_IS_SRGB)base=pow(max(base,vec3(.0001)),vec3(.4545));
    vec3 stone=mix(vec3(.32,.33,.31),vec3(.65,.39,.2),dry);
    stone=mix(stone,vec3(.235,.192,.19),ash);
    float strata=sin(wp.y*2.7+grain*3.+broad*8.);
    base=mix(base,stone*(.91+.1*strata+.14*grain),cliff*.88);
    base=mix(base,base*vec3(.70,.61,.59),ash);
    base=mix(base,vec3(.265,.234,.222),ash*coast*.86);
    base=mix(base,vec3(.92,.66,.36),dry*(1.-cliff)*.29);
    float wet=1.-smoothstep(.06,.68,wp.y+.25*(grain-.5));
    float ripple=sin(grid.x*10.+grid.y*3.+grain*2.5+broad*13.);
    base*=1.+dry*.055*ripple*near_weight;
    base*=mix(.60,1.,1.-wet)*(.98+.44*(broad-.5)+.28*(grain-.5));
    base*=mix(1.,ratio,near_weight*(OUTPUT_IS_SRGB?.92:.55));
    base*=COLOR.r*COLOR.g;
    // Keep detail on deep volcanic gravel and break up the repeating dune bands.
    base*=mix(1.,.82+.31*grain+.29*(broad-.5),ash+dry);
    base*=mix(1.,.88,dry);
    base*=1.-.26*ash*smoothstep(.04,.31,abs(grain-.5));
    ALBEDO=OUTPUT_IS_SRGB?base*.69:pow(max(base,vec3(.001)),vec3(2.2));
    ROUGHNESS=mix(.92,.34,wet);
    vec3 perturb=vec3(dFdx(grain),dFdy(grain),0.);
    NORMAL=normalize(NORMAL-clamp(perturb,vec3(-.12),vec3(.12))*near_weight*.78);
}
