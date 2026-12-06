import { connection } from "next/server";
import { getLandingData } from "@/server/services/landing";
import { AboutSchool } from "./about";
import { Announcements } from "./announcements";
import { CallToAction } from "./cta";
import { Contact } from "./contact";
import { FAQ } from "./faq";
import { Facilities } from "./facilities";
import { LandingFooter } from "./footer";
import { Hero } from "./hero";
import { MajorDetails } from "./major-details";
import { MajorsGrid } from "./majors";
import { Navbar } from "./navbar";
import { RegistrationFlow, Requirements } from "./registration";
import { ScheduleFees } from "./schedule-fees";

export async function LandingContent() {
  await connection();
  const data = await getLandingData();

  return (
    <>
      <Navbar data={data} />
      <main>
        <Hero data={data} />
        <AboutSchool data={data} />
        <MajorsGrid data={data} />
        <MajorDetails data={data} />
        <Facilities />
        <RegistrationFlow />
        <Requirements data={data} />
        <ScheduleFees data={data} />
        <Announcements data={data} />
        <FAQ data={data} />
        <CallToAction data={data} />
        <Contact data={data} />
      </main>
      <LandingFooter data={data} />
    </>
  );
}
