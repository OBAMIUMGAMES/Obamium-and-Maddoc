shader_type sky;
uniform sampler2D field : repeat_enable,filter_linear_mipmap;
void sky(){
    vec3 ray=EYEDIR;
    float h=max(.0,ray.y);
    float daylight=pow(max(0.,dot(ray,normalize(vec3(-.67,.67,-.4)))),6.);
    vec3 haze=vec3(.91,.75,.60);
    vec3 zenith=vec3(.105,.32,.52);
    vec3 col=mix(haze,zenith,1.-exp(-h*4.8));
    vec2 uv=ray.xz/(h+.115)*vec2(.125,.22);
    float n=texture(field,uv*.32).r;
    n=.68*n+.32*texture(field,uv*.94+n*.086).r;
    float shape=smoothstep(.43,.69,n)*smoothstep(.025,.16,h);
    col=mix(col,mix(vec3(.63,.64,.69),vec3(1.,.93,.79),smoothstep(.45,.7,n)),shape*.84);
    col+=vec3(.45,.31,.16)*daylight;
    if(ray.y<0.)col=mix(haze,vec3(.35,.34,.37),smoothstep(.0,.44,-ray.y));
    COLOR=pow(col,vec3(2.2));
}
