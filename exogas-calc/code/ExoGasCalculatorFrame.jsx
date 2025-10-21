import * as React from "react";
import ExoGasCalculator from "./ExoGasCalculator";

// Wrapper neutral para Framer (sin import de "framer")
export default function ExoGasCalculatorFrame() {
  return (
    <div style={{ width: "100%", height: "100%", overflow: "auto" }}>
      <ExoGasCalculator />
    </div>
  );
}
