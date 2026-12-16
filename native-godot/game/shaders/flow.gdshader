shader_type spatial;
render_mode cull_disabled;
uniform int mode=0;
uniform sampler2D field : repeat_enable,filter_linear_mipmap;
varying vec3 wp;
void vertex(){
    wp=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
    if(mode==0)VERTEX.y+=.045*sin(wp.x*.54+wp.z*.43+TIME*1.45);
}
void fragment(){
    bool falls=mode==3;
    float speed=TIME*(falls ? 1.+.04*mod(round(COLOR.r*255.),4.) : 1.);
    float steep=falls ? 1. : smoothstep(.012,.19,UV2.y);
    vec2 stream=falls ? vec2(UV.x*.84,sqrt(max(.0,UV.y*4.)+.5)*.49-speed*.66) : vec2((wp.x+wp.z)*.18,wp.y*.061+speed*.43);
    vec2 water=wp.xz*.102-UV*.077*TIME;
    if(mode==0)water=wp.xz*.06+TIME*vec2(.02,.035);
    vec2 uv=mix(water,stream,steep);
    float n=texture(field,uv*.45+vec2(.041,.02)*speed).r;
    float p=texture(field,uv*1.37+vec2(.021,-.015)*speed+n*.17).r;
    float q=.64*n+.36*p;
    if(mode==2 || falls){
        float heat=clamp(smoothstep(.36,.65,q)+steep*.25-(falls?COLOR.g*.1:0.),0.,1.);
        vec3 hot=mix(vec3(.1,.013,.008),vec3(1.,.082,.002),smoothstep(.07,.55,heat));
        hot=mix(hot,vec3(1.,.69,.105),smoothstep(.59,.98,heat));
        ALBEDO=hot*.28;
        EMISSION=hot*(.42+.85*heat);
        ROUGHNESS=.67;
    }else{
        float depth=max(.0,UV2.x);
        float edge=1.-smoothstep(.03,.56,abs(depth+.13*sin(TIME*1.5+wp.x*.5)+.22*(n-.5)));
        vec3 base=mix(vec3(.019,.28,.27),vec3(.006,.057,.14),smoothstep(.0,8.,depth));
        vec3 glint=mix(base,vec3(.46,.79,.87),smoothstep(.41,.72,p)*.25);
        float foam=clamp(edge*smoothstep(.29,.64,n)+steep*(.48+.85*(p-.31)),0.,1.);
        float streak=texture(field,vec2(wp.x*.12+wp.z*.013,wp.y*.014+TIME*.2)).r;
        foam=max(foam,steep*smoothstep(.35,.8,streak)*.86);
        foam=max(foam,steep*smoothstep(.34,.72,p)*.83);
        ALBEDO=mix(glint,vec3(.68,.86,.92),foam)*.67;
        float rim=pow(1.-clamp(dot(NORMAL,VIEW),0.,1.),4.);
        EMISSION=vec3(.23,.41,.53)*(rim*.32+foam*.36);
        ROUGHNESS=.28;
        NORMAL=normalize(NORMAL+vec3(n-.5,0.,p-.5)*.42);
    }
}
