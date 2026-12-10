import React, { useEffect, useRef } from 'react';
import { ArrowUpRight, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { paths } from './store.js';

export const storyGroups = [
  {
    slug: 'mi-chu', name: 'Mì Chũ', title: 'Chuyện kể từ những sợi mì',
    intro: 'Có bữa sáng vội, có nồi lẩu quây quần. Mỗi kiểu sợi mì mang đến một cách thưởng thức khác nhau trong căn bếp nhà.',
    products: [
      { slug: 'mi-truyen-thong', name: 'Mì Chũ truyền thống', title: 'Một bát mì, một bữa nhà', text: 'Nồi nước dùng vừa sôi, thêm một ít rau và những sợi mì gạo là bữa sáng đã bắt đầu. Mì truyền thống mang nét quen thuộc của món ăn giản dị, dễ kết hợp cùng những nguyên liệu sẵn có trong bếp.' },
      { slug: 'mi-rau-cu', name: 'Mì Chũ rau củ', title: 'Thêm màu cho bữa cơm', text: 'Một đĩa mì nhiều màu khiến bữa ăn thường ngày vui mắt hơn. Bạn có thể xào cùng rau theo mùa, hoặc chan nước dùng nóng để cả nhà đổi món. Mỗi lần vào bếp là một cách phối hợp mới.' },
      { slug: 'mi-gao-lut', name: 'Mì Chũ gạo lứt', title: 'Đổi vị từ hạt gạo', text: 'Từ gạo lứt đến sợi mì khô, nguyên liệu quen được kể lại bằng một hình dáng khác. Một bát mì trộn thêm rau, nấm và nước sốt vừa khẩu vị là gợi ý cho ngày bạn muốn thay đổi thực đơn.' },
      { slug: 'mi-ngu-sac', name: 'Mì ngũ sắc', title: 'Năm sắc màu trên đĩa', text: 'Những sợi mì nhiều màu gợi cảm hứng cho một đĩa trộn thật đẹp mắt. Chọn thêm rau xanh và món ăn kèm bạn thích, rồi nhẹ tay trộn đều. Bữa ăn trở thành dịp để cả nhà cùng lựa chọn và cùng thưởng thức.' },
      { slug: 'mi-lau-soi-to', name: 'Mì lẩu sợi to', title: 'Đợi nhau bên nồi lẩu', text: 'Nồi lẩu giữa bàn thường giữ mọi người ngồi lại lâu hơn. Sợi mì rộng được thêm vào theo từng lượt, vừa đủ cho người đang chờ bát nóng. Món ăn ngon còn có câu chuyện rôm rả quanh bàn.' },
    ],
  },
  {
    slug: 'gao', name: 'Gạo', title: 'Hạt gạo đi cùng bữa nhà',
    intro: 'Từ nồi cơm hằng ngày đến chõ xôi cuối tuần, mỗi loại gạo góp một hương vị vào những bữa ăn thân thuộc.',
    products: [
      { slug: 'gao-nep', name: 'Gạo nếp', title: 'Hẹn nhau bữa xôi sáng', text: 'Gạo nếp gợi đến chõ xôi mở nắp còn nghi ngút hơi. Có hôm ăn cùng muối vừng, có hôm thêm đậu hay món mặn. Một món quen mà mỗi gia đình lại có cách chuẩn bị và ký ức riêng.' },
      { slug: 'gao-te', name: 'Gạo tẻ', title: 'Nồi cơm chờ cả nhà', text: 'Bữa cơm có thể chỉ là đĩa rau, bát canh và món kho quen thuộc. Nồi cơm trắng ở giữa mâm nối những món ăn ấy lại. Gạo tẻ vì thế luôn có chỗ trong căn bếp, từ ngày bận rộn đến bữa cơm đông người.' },
      { slug: 'gao-bao-thai-hong', name: 'Gạo Bao Thai hồng', title: 'Từ hạt gạo đến sợi mì', text: 'Trong danh mục Chũ Farm, Bao Thai hồng nối câu chuyện về gạo với câu chuyện về mì Chũ. Bạn có thể tìm hiểu nguyên liệu, chọn quy cách phù hợp rồi dùng cho bữa cơm gia đình. Hạt gạo mở đầu cho nhiều món ăn thân quen.' },
      { slug: 'gao-lut-huyet-rong', name: 'Gạo lứt huyết rồng', title: 'Một sắc gạo khác trong bếp', text: 'Hạt gạo đỏ nâu mang đến một lựa chọn khác cho thực đơn. Thử bắt đầu với lượng nhỏ, nấu theo hướng dẫn trên bao bì và điều chỉnh cho hợp khẩu vị. Có thể dùng cho bữa cơm hoặc đổi sang món cháo.' },
    ],
  },
  {
    slug: 'nong-san', name: 'Nông sản', title: 'Thức quà cho những lúc thong thả',
    intro: 'Một tách trà, đĩa quả sấy hay món canh nóng. Những sản phẩm nhỏ góp thêm hương vị cho giờ nghỉ và bữa ăn gia đình.',
    products: [
      { slug: 'vai-say', name: 'Vải thiều sấy', title: 'Giữ chút mùa vải bên bàn trà', text: 'Quả vải sấy gợi nhớ đến những ngày mùa quả chín. Tách một quả, bày ra đĩa nhỏ và nhâm nhi cùng người thân là một cách thưởng thức giản dị. Một hộp vải cũng có thể thành món quà gửi người xa.' },
      { slug: 'mat-ong', name: 'Mật ong hoa vải', title: 'Một chút ngọt cho ngày mới', text: 'Chỉ một lượng mật ong vừa khẩu vị cũng đủ đổi vị cho ly đồ uống quen. Có người thích pha cùng nước, có người dùng khi chế biến món ăn. Từ chai mật nhỏ, căn bếp có thêm một nguyên liệu để thử nhiều cách kết hợp.' },
      { slug: 'nam-huong', name: 'Nấm hương khô', title: 'Góc bếp chờ nồi canh nóng', text: 'Gói nấm khô thường được để dành cho hôm muốn nấu canh, kho hoặc xào rau. Chuẩn bị nấm theo hướng dẫn trên bao bì rồi kết hợp với nguyên liệu trong ngày. Một món ăn quen lại có thêm hương vị để cả nhà thưởng thức.' },
      { slug: 'nhan-say', name: 'Nhãn sấy', title: 'Chậm rãi tách từng quả', text: 'Nhãn sấy nguyên quả là món nhâm nhi cần một chút thong thả. Tách lớp vỏ, bỏ hạt rồi thưởng thức phần cùi bên trong. Đặt một đĩa nhỏ giữa bàn, câu chuyện có thể bắt đầu từ những món quà quê mỗi người từng nhớ.' },
      { slug: 'long-nhan', name: 'Long nhãn', title: 'Chút ngọt trong bát chè', text: 'Phần cùi nhãn sấy đã tách vỏ và hạt tiện để thêm vào món chè hoặc tách trà. Chọn lượng vừa đủ với khẩu vị, kết hợp cùng nguyên liệu bạn yêu thích. Một bát chè cuối tuần là dịp để cả nhà ngồi lại.' },
      { slug: 'chuoi-say', name: 'Chuối sấy', title: 'Món giòn cho phút nghỉ tay', text: 'Những lát chuối sấy giòn dễ chia thành phần nhỏ cho giờ nghỉ. Rót một cốc nước, lấy ra đĩa vừa đủ và tạm dừng công việc ít phút. Một món ăn nhẹ quen thuộc cũng có thể làm buổi trò chuyện thêm vui.' },
      { slug: 'tra-hoa-cuc-chi', name: 'Trà hoa cúc chi', title: 'Dành một khoảng yên cho tách trà', text: 'Những nụ hoa khô chờ được pha trong chiếc ấm nhỏ. Làm theo hướng dẫn trên bao bì, đợi trà ngấm rồi thưởng thức từng ngụm theo khẩu vị. Đôi khi, niềm vui chỉ là ngồi bên cửa sổ cùng một tách trà còn ấm.' },
      { slug: 'vo-buoi-say-deo', name: 'Vỏ bưởi sấy dẻo', title: 'Một cách thưởng thức vị bưởi', text: 'Vỏ bưởi được chế biến thành những sợi dẻo để nhâm nhi. Bày một ít ra đĩa, dùng cùng trà và chia sẻ với người thân. Một phần nguyên liệu quen lại trở thành món quà nhỏ cho giờ nghỉ.' },
    ],
  },
];

export default function CategoryStories() {
  const root = useRef(null);
  useEffect(() => {
    if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const elements = root.current.querySelectorAll('.story-reveal');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    elements.forEach((element) => { element.classList.add('story-motion-ready'); observer.observe(element); });
    return () => {
      observer.disconnect();
      elements.forEach((element) => element.classList.remove('story-motion-ready', 'is-visible'));
    };
  }, []);

  return <section className="shop-section category-stories" ref={root} aria-labelledby="category-stories-heading">
    <div className="region-intro">
      <div><span className="eyebrow"><BookOpen size={17} aria-hidden="true" /> Chuyện bên bếp nhà</span>
        <h2 className="section-title" id="category-stories-heading">Mỗi sản phẩm, một câu chuyện</h2>
        <p>Chọn danh mục để đọc chuyện món ăn, tìm cảm hứng vào bếp và xem sản phẩm bạn thích.</p>
      </div>
    </div>
    <nav className="story-category-nav inline-actions" aria-label="Danh mục câu chuyện">
      {storyGroups.map((group) => <a className="btn btn-secondary" key={group.slug} href={`#cau-chuyen-${group.slug}`}>{group.name}</a>)}
    </nav>
    {storyGroups.map((group) => <section className="category-story-group" id={`cau-chuyen-${group.slug}`} key={group.slug} tabIndex={-1} aria-labelledby={`story-heading-${group.slug}`}>
      <header className="category-story-header story-reveal">
        <div><span className="eyebrow">{group.name}</span><h3 id={`story-heading-${group.slug}`}>{group.title}</h3><p>{group.intro}</p></div>
        <Link className="btn btn-secondary" to={`${paths.catalog}?nhom=${group.slug}`}>Mua {group.name.toLowerCase()} <ArrowUpRight size={17} aria-hidden="true" /></Link>
      </header>
      <div className="product-story-grid">{group.products.map((product) => <article className="product-story-card story-reveal" key={product.slug}>
        <div className="product-story-heading"><img src={`/images/${product.slug}.webp`} alt={product.name} width="88" height="88" loading="lazy" decoding="async" /><div><span>{product.name}</span><h4>{product.title}</h4></div></div>
        <p>{product.text}</p>
        <Link className="text-link" to={`${paths.catalog}/${product.slug}`}>Xem sản phẩm <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </article>)}</div>
    </section>)}
  </section>;
}
