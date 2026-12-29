package com.family.portfolio.account;

import static org.junit.jupiter.api.Assertions.*;
import static com.family.portfolio.account.FamilyApi.*;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

class FamilyApiTest {
    @Test void splitPlannerBySectionAndDay(){
        var doc=new ObjectMapper().readTree("""
            {"days":{"2026-12-29":{"water":7,"label":"Today"},"2026-12-30":{"label":"Tomorrow"}},
            "tasks":[{"date":"2026-12-30","title":"Later"}],"income":{"jan":12},"vault":"secret"}
            """);
        String date="2026-12-29";
        String today=project(doc,Section.TODAY,date).toString();
        assertTrue(today.contains("Today"));
        assertFalse(today.contains("water")||today.contains("Tomorrow")||today.contains("Later"));
        assertFalse(project(doc,Section.WELLBEING,date).toString().contains("label"));
        assertFalse(project(doc,Section.PLAN,date).containsKey("income"));
        for(Section s:Section.values())assertFalse(project(doc,s,date).containsKey("vault"));
    }
}
