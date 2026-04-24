import BannerBlock from "../blocks/BannerBlock.jsx";
import ProductGridBlock from "../blocks/ProductGridBlock.jsx";
import FooterBlock from "../blocks/FooterBlock.jsx";

export function renderBlock(block, { products }) {
    if (!block?.type) return null;

    const data = block.props && typeof block.props === "object" ? block.props : block;

    switch (block.type) {
        case "banner":
            return <BannerBlock data={data} />;

        case "productGrid":
            return (
                <ProductGridBlock
                    products={products}
                    title={data?.title}
                    columns={data?.columns}
                />
            );

        case "footer":
            return <FooterBlock data={data} />;

        default:
            return null;
    }
}
