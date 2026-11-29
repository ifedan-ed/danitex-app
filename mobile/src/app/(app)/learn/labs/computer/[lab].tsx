// One computer lab, by its id (web/src/complabs/ComputerLabPage.tsx). All
// nineteen are worked in the app; an id that is no lab says so.
import { useLocalSearchParams } from "expo-router";

import { Screen } from "@/components/Screen";
import { Empty } from "@/components/ui";
import { SafetyLab } from "@/features/labs/computer/safety/SafetyLab";
import { DatabasesLab } from "@/features/labs/computer/databases/DatabasesLab";
import { GraphicsLab } from "@/features/labs/computer/graphics/GraphicsLab";
import { EmailLab } from "@/features/labs/computer/email/EmailLab";
import { BrowserLab } from "@/features/labs/computer/browser/BrowserLab";
import { NetworksLab } from "@/features/labs/computer/networks/NetworksLab";
import { FlowchartsLab } from "@/features/labs/computer/flowcharts/FlowchartsLab";
import { BasesLab } from "@/features/labs/computer/bases/BasesLab";
import { BasicsLab } from "@/features/labs/computer/basics/BasicsLab";
import { BootLab } from "@/features/labs/computer/boot/BootLab";
import { labOf } from "@/features/labs/computer/catalogue";
import { FilesLab } from "@/features/labs/computer/files/FilesLab";
import { GatesLab } from "@/features/labs/computer/gates/GatesLab";
import { GoLab } from "@/features/labs/computer/go/GoLab";
import { InsideLab } from "@/features/labs/computer/inside/InsideLab";
import { LinuxLab } from "@/features/labs/computer/linux/LinuxLab";
import { PythonLab } from "@/features/labs/computer/python/PythonLab";
import { SheetsLab } from "@/features/labs/computer/sheets/SheetsLab";
import { SlidesLab } from "@/features/labs/computer/slides/SlidesLab";
import { WordLab } from "@/features/labs/computer/word/WordLab";

export default function ComputerLab() {
  const { lab: id } = useLocalSearchParams<{ lab: string }>();
  const lab = labOf(id);
  if (!lab) return <Screen title="Computer labs"><Empty icon="search" title="There is no such lab" /></Screen>;
  switch (lab.id) {
    case "inside": return <InsideLab lab={lab} />;
    case "boot": return <BootLab lab={lab} />;
    case "basics": return <BasicsLab lab={lab} />;
    case "files": return <FilesLab lab={lab} />;
    case "word": return <WordLab lab={lab} />;
    case "sheets": return <SheetsLab lab={lab} />;
    case "slides": return <SlidesLab lab={lab} />;
    case "safety": return <SafetyLab lab={lab} />;
    case "databases": return <DatabasesLab lab={lab} />;
    case "graphics": return <GraphicsLab lab={lab} />;
    case "email": return <EmailLab lab={lab} />;
    case "browser": return <BrowserLab lab={lab} />;
    case "networks": return <NetworksLab lab={lab} />;
    case "flowcharts": return <FlowchartsLab lab={lab} />;
    case "python": return <PythonLab lab={lab} />;
    case "go": return <GoLab lab={lab} />;
    case "gates": return <GatesLab lab={lab} />;
    case "bases": return <BasesLab lab={lab} />;
    case "linux": return <LinuxLab lab={lab} />;
  }
}
