import type { Metadata } from "next";
import { InstallGuide } from "./InstallGuide";

export const metadata: Metadata = {
  title: "Install Knight Club",
  description:
    "A visual guide to adding Knight Club to your Home Screen and turning on game alerts on iPhone, iPad or Android.",
};

export default function InstallPage() {
  return <InstallGuide />;
}
