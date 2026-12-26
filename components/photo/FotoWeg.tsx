export function FotoWeg({ was = "Fotos" }: { was?: "Fotos" | "Videos" }) {
  return (
    <div className="flex max-w-md flex-col gap-2 text-center" data-testid="foto-weg">
      <h1 className="text-2xl font-bold">Nicht mehr da</h1>
      <p className="text-white/70">
        {was} bleiben 24 Stunden abrufbar, danach werden sie gelöscht. Auf dem Handy gespeicherte {was} bleiben natürlich
        erhalten.
      </p>
    </div>
  );
}
