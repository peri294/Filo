import { Scissors, Sparkles } from "lucide-react";

/** Ícono del rubro de un local: tijera para barberías y peluquerías, destellos para estética. */
export function RubroIcon({ rubro, className }: { rubro: string; className?: string }) {
  const Icon = rubro === "ESTETICA" ? Sparkles : Scissors;
  return <Icon className={className} aria-hidden />;
}
