import Image, { type ImageProps } from "next/image";

type AppImageProps = Omit<ImageProps, "width" | "height"> & {
  width?: ImageProps["width"];
  height?: ImageProps["height"];
};

export default function AppImage({ width, height, ...props }: AppImageProps) {
  if (props.fill) {
    return <Image {...props} />;
  }
  return <Image width={width ?? 256} height={height ?? 256} {...props} />;
}
