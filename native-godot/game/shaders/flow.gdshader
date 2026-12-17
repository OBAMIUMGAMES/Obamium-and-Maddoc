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
    vec2 water=wp.xz*.102-UV*.077*mod(TIME,120.);
    if(mode==1 && steep>.02)stream=vec2(wp.x*.22,(wp.y+wp.z*.24)*.027+TIME*.29);
    if(mode==0)water=wp.xz*.06+TIME*vec2(.02,.035);
    vec2 uv=mix(water,stream,steep);
    float n=texture(field,uv*.45+vec2(.041,.02)*speed).r;
    float p=texture(field,uv*1.37+vec2(.021,-.015)*speed+n*.17).r;
    float q=.64*n+.36*p;
    if(mode==2 || falls){
        float crack=1.-smoothstep(.016,.076,abs(q-.51));
        float heat=mix(crack*(.84+.16*p),smoothstep(.34,.66,q)*.78+.22,steep);
        vec3 hot=mix(vec3(.019,.009,.012),vec3(1.,.082,.002),smoothstep(.07,.55,heat));
        hot=mix(hot,vec3(1.,.69,.105),smoothstep(.59,.98,heat));
        ALBEDO=hot*.28;
        EMISSION=hot*(.42+.85*heat);
        ROUGHNESS=.67;
    }else{
        float depth=max(.0,UV2.x);
        float edge=1.-smoothstep(.04,.89,abs(depth+.19*sin(TIME*1.8+wp.x*.37)+.46*(n-.5)));
        float shore=1.-smoothstep(.0,1.55,depth);
        float lace=1.-smoothstep(.015,.115,abs(fract(depth*1.3+TIME*.27+n*.84)-.5));
        vec3 base=mix(vec3(.014,.34,.30),vec3(.004,.072,.135),smoothstep(.0,8.,depth));
        vec3 glint=mix(base,vec3(.46,.79,.87),smoothstep(.41,.72,p)*.25);
        float foam=clamp(edge*smoothstep(.29,.64,n)+steep*(.48+.85*(p-.31)),0.,1.);
        float streak=texture(field,vec2(wp.x*.12+wp.z*.013,wp.y*.014+TIME*.2)).r;
        foam=max(foam,steep*smoothstep(.35,.8,streak)*.86);
        foam=max(foam,steep*smoothstep(.34,.72,p)*.83);
        foam=clamp(foam+shore*(.27+.6*lace)+.23*steep,0.,1.);
        glint*=.83+.41*(n-.4);
        ALBEDO=mix(glint,vec3(.75,.91,1.),foam)*.68;
        float rim=pow(1.-clamp(dot(NORMAL,VIEW),0.,1.),4.);
        EMISSION=vec3(.23,.41,.53)*(rim*.21+foam*.52);
        if(mode==0)EMISSION+=vec3(.002,.092,.096)*(1.-edge)*(.55+.45*p);
        ROUGHNESS=.31;
        NORMAL=normalize(NORMAL+vec3(n-.5,0.,p-.5)*.42);
    }
}
